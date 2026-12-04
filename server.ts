import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf("--port");
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolvePort();
const isProduction = process.env.NODE_ENV === "production";
const LOCAL_R2_DIR = path.resolve(__dirname, ".r2-local");

const ALLOWED_MIME_PREFIXES = ["image/", "video/", "application/pdf"];
const localLinkRegistry = new Map<
  string,
  { destinationUrl: string; campaignId: string; creatorId: string; active: boolean }
>();

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "file";
}

function sanitizeBrandUsername(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 50);
  if (!/^[a-z0-9][a-z0-9._-]{1,48}[a-z0-9]$/.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

function sanitizeDisplayName(input: unknown): string {
  if (typeof input !== "string") return "Agaseke Partner";
  const cleaned = input
    .replace(/[\r\n"<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "Agaseke Partner";
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getValidatedWorkerBaseUrl(): string | null {
  const raw = process.env.CLOUDFLARE_WORKER_URL?.trim();
  if (!raw) return null;
  if (!isSafeHttpUrl(raw)) {
    throw Object.assign(new Error("Invalid CLOUDFLARE_WORKER_URL configuration."), { status: 500 });
  }
  return raw.replace(/\/$/, "");
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw Object.assign(
      new Error("AI service is not configured. Check GEMINI_API_KEY in Settings > Secrets."),
      { status: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const error = err as { status?: number; code?: number; message?: string };
  const rawMessage = error?.message || "Unexpected error contacting AI service.";
  const status = error?.status || error?.code || 500;

  if (status === 503) {
    return { status: 503, message: rawMessage };
  }
  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED") || status === 403) {
    return {
      status: 403,
      message: "API key rejected. Please check or update your key in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      message: "Rate limit reached. Please retry shortly or verify quota in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("NOT_FOUND") || status === 404) {
    return {
      status: 502,
      message: "Configured model was unavailable. Please try again.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();

  // Binary upload route for Cloudflare R2 via Worker (or local confined preview store)
  app.put(
    "/api/r2/upload",
    express.raw({ type: ["image/*", "video/*", "application/pdf"], limit: "25mb" }),
    async (req, res) => {
      try {
        const contentType = String(req.headers["content-type"] || "");
        if (!ALLOWED_MIME_PREFIXES.some((prefix) => contentType.startsWith(prefix))) {
          res.status(415).json({ error: "Only image, video, and PDF uploads are supported." });
          return;
        }
        const body = req.body as Buffer;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: "Empty upload payload." });
          return;
        }

        const brandId = sanitizeSegment(String(req.headers["x-brand-id"] || "workspace"));
        const folder = sanitizeSegment(String(req.headers["x-folder"] || "campaign-assets"));
        const fileName = sanitizeSegment(String(req.headers["x-file-name"] || `asset-${Date.now()}`));

        const workerBase = getValidatedWorkerBaseUrl();
        if (workerBase) {
          const workerRes = await fetch(`${workerBase}/r2/upload`, {
            method: "PUT",
            headers: {
              "Content-Type": contentType,
              "x-brand-id": brandId,
              "x-folder": folder,
              "x-file-name": fileName,
              "x-agaseke-worker-secret": process.env.CLOUDFLARE_WORKER_SHARED_SECRET || "",
            },
            body: new Uint8Array(body),
          });
          const data = await workerRes.json();
          if (!workerRes.ok) {
            res.status(workerRes.status).json({ error: data?.error || "Cloudflare R2 upload failed." });
            return;
          }
          res.json(data);
          return;
        }

        // Local sandbox fallback when CLOUDFLARE_WORKER_URL is not configured yet
        const stampedName = `${Date.now()}-${fileName}`;
        const targetDir = path.resolve(LOCAL_R2_DIR, brandId, folder);
        if (!targetDir.startsWith(LOCAL_R2_DIR + path.sep)) {
          res.status(400).json({ error: "Invalid storage path." });
          return;
        }
        fs.mkdirSync(targetDir, { recursive: true });
        const targetFile = path.resolve(targetDir, stampedName);
        if (!targetFile.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: "Invalid file path." });
          return;
        }
        fs.writeFileSync(targetFile, body);
        const key = `${brandId}/${folder}/${stampedName}`;
        res.json({
          key,
          mediaUrl: `/api/r2/media/${encodeURIComponent(brandId)}/${encodeURIComponent(folder)}/${encodeURIComponent(stampedName)}`,
          contentType,
          storage: "local-r2-preview",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upload failed.";
        res.status(500).json({ error: message });
      }
    }
  );

  // Serve local preview R2 objects safely
  app.get("/api/r2/media/:brandId/:folder/:file", (req, res) => {
    const brandId = sanitizeSegment(req.params.brandId);
    const folder = sanitizeSegment(req.params.folder);
    const file = sanitizeSegment(req.params.file);
    const targetFile = path.resolve(LOCAL_R2_DIR, brandId, folder, file);
    if (!targetFile.startsWith(LOCAL_R2_DIR + path.sep) || !fs.existsSync(targetFile)) {
      res.status(404).send("Media not found");
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(targetFile);
  });

  app.use(express.json({ limit: "1mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "agaseke-brands",
      cloudflareWorkerConfigured: Boolean(process.env.CLOUDFLARE_WORKER_URL?.trim()),
    });
  });

  // Transactional email via Cloudflare Worker -> Amazon SES
  app.post("/api/email/send", async (req, res) => {
    try {
      const {
        toEmail,
        subject,
        textBody,
        htmlBody,
        category,
        brandUsername,
        companyName,
        replyToEmail,
      } = req.body ?? {};
      if (
        !toEmail ||
        typeof toEmail !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail.trim())
      ) {
        res.status(400).json({ error: "Valid recipient email is required." });
        return;
      }
      if (!subject || !textBody) {
        res.status(400).json({ error: "Email subject and body are required." });
        return;
      }

      const cleanUsername = sanitizeBrandUsername(brandUsername);
      const safeCompany = cleanUsername ? sanitizeDisplayName(companyName) : "Agaseke for Brands";
      const fromEmail = cleanUsername
        ? `"${safeCompany}" <${cleanUsername}@brands.agaseke.me>`
        : '"Agaseke for Brands" <no-reply@brands.agaseke.me>';
      const cleanReplyTo =
        typeof replyToEmail === "string" &&
        !/[\r\n]/.test(replyToEmail) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyToEmail.trim())
          ? replyToEmail.trim().slice(0, 160)
          : undefined;

      const workerBase = getValidatedWorkerBaseUrl();
      if (workerBase) {
        const workerRes = await fetch(`${workerBase}/email/send`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-agaseke-worker-secret": process.env.CLOUDFLARE_WORKER_SHARED_SECRET || "",
          },
          body: JSON.stringify({
            toEmail: toEmail.trim(),
            subject: String(subject).replace(/[\r\n]+/g, " ").slice(0, 200),
            textBody: String(textBody).slice(0, 6000),
            htmlBody: htmlBody ? String(htmlBody).slice(0, 24000) : undefined,
            category: String(category || "notification").slice(0, 60),
            brandUsername: cleanUsername,
            companyName: cleanUsername ? safeCompany : undefined,
            replyToEmail: cleanReplyTo,
          }),
        });
        const data = await workerRes.json();
        if (!workerRes.ok) {
          res.status(workerRes.status).json({ error: data?.error || "Amazon SES worker failed." });
          return;
        }
        res.json({ ...data, fromEmail: data?.fromEmail || fromEmail, replyTo: cleanReplyTo });
        return;
      }

      res.json({
        sent: false,
        queuedLocalPreview: true,
        provider: "ses-worker-unconfigured",
        messageId: `local_preview_${Date.now()}`,
        fromEmail,
        replyTo: cleanReplyTo,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to dispatch email.";
      res.status(500).json({ error: message });
    }
  });

  // Sync unique tracking link into Cloudflare KV (and local redirect map)
  app.post("/api/links/sync", async (req, res) => {
    try {
      const { code, slug, destinationUrl, campaignId, creatorId, brandId, active } = req.body ?? {};
      if (!code || !destinationUrl || !isSafeHttpUrl(String(destinationUrl))) {
        res.status(400).json({ error: "Valid tracking link code and http(s) destinationUrl required." });
        return;
      }
      const cleanCode = sanitizeSegment(String(code));
      localLinkRegistry.set(cleanCode, {
        destinationUrl: String(destinationUrl),
        campaignId: String(campaignId || ""),
        creatorId: String(creatorId || ""),
        active: active !== false,
      });

      const workerBase = getValidatedWorkerBaseUrl();
      if (workerBase) {
        const workerRes = await fetch(`${workerBase}/links/sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-agaseke-worker-secret": process.env.CLOUDFLARE_WORKER_SHARED_SECRET || "",
          },
          body: JSON.stringify({
            code: cleanCode,
            slug,
            destinationUrl,
            campaignId,
            creatorId,
            brandId,
            active: active !== false,
          }),
        });
        const data = await workerRes.json();
        if (!workerRes.ok) {
          res.status(workerRes.status).json({ error: data?.error || "Worker KV sync failed." });
          return;
        }
        res.json({ synced: true, edge: "cloudflare-kv", code: cleanCode });
        return;
      }

      res.json({ synced: true, edge: "local-preview", code: cleanCode });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Link sync error.";
      res.status(500).json({ error: message });
    }
  });

  // Local shortlink redirect handler (/r/:slug/:code)
  app.get("/r/:slug/:code", (req, res) => {
    const cleanCode = sanitizeSegment(req.params.code);
    const entry = localLinkRegistry.get(cleanCode);
    if (!entry) {
      res.status(404).send("Tracking link not found.");
      return;
    }
    if (!entry.active) {
      res.status(410).send("Tracking link paused.");
      return;
    }
    res.redirect(302, entry.destinationUrl);
  });

  // 1. AI Campaign Strategy Planner
  app.post("/api/ai/strategy", async (req, res) => {
    try {
      const { brandName, product, objective, budget, currency, audience, formats } = req.body ?? {};
      if (!product || typeof product !== "string" || !product.trim()) {
        res.status(400).json({ error: "Please provide a product or campaign focus." });
        return;
      }

      const safeBudget = Number(budget) > 0 ? Number(budget) : 3500;
      const safeCurrency = currency === "RWF" ? "RWF" : "USD";
      const selectedFormats =
        Array.isArray(formats) && formats.length > 0 ? formats.join(", ") : "Video, Photo, Link";

      const ai = createGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: [
            `Brand: ${String(brandName || "Brand Partner").slice(0, 100)}`,
            `Product / Focus: ${product.trim().slice(0, 500)}`,
            `Objective: ${String(objective || "Conversions").slice(0, 80)}`,
            `Total Budget: ${safeBudget} ${safeCurrency}`,
            `Target Audience: ${String(audience || "Young urban professionals in East Africa").slice(0, 200)}`,
            `Allowed Campaign Formats: ${selectedFormats}`,
          ].join("\n"),
          config: {
            systemInstruction:
              "You are a concise, data-driven creator marketing strategist for Agaseke for Brands (brands.agaseke.me), where brands partner with verified East African & global creators using Video, Photo, and unique trackable Link campaigns. Keep every string tight, crisp, and actionable—no fluff or generic marketing buzzwords.",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recommendedTitle: { type: Type.STRING, description: "Short campaign title (max 6 words)" },
                primaryFormat: {
                  type: Type.STRING,
                  description: "One of: video, photo, link",
                },
                summary: { type: Type.STRING, description: "Two crisp sentences explaining the strategy." },
                budgetSplit: {
                  type: Type.ARRAY,
                  description: "3 budget allocation buckets summing to 100%",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      channel: { type: Type.STRING },
                      percentage: { type: Type.INTEGER },
                      amount: { type: Type.INTEGER },
                      note: { type: Type.STRING, description: "Max 8 words" },
                    },
                    required: ["channel", "percentage", "amount", "note"],
                  },
                },
                creatorMix: {
                  type: Type.ARRAY,
                  description: "2-3 recommended creator tiers",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      tier: { type: Type.STRING },
                      count: { type: Type.INTEGER },
                      payoutPerCreator: { type: Type.INTEGER },
                      focus: { type: Type.STRING, description: "Max 8 words" },
                    },
                    required: ["tier", "count", "payoutPerCreator", "focus"],
                  },
                },
                contentAngles: {
                  type: Type.ARRAY,
                  description: "3 concise creative angles",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      hook: { type: Type.STRING, description: "Max 10 words" },
                      format: { type: Type.STRING, description: "Video, Photo, or Link" },
                      cta: { type: Type.STRING, description: "Max 8 words" },
                    },
                    required: ["hook", "format", "cta"],
                  },
                },
                projectedMetrics: {
                  type: Type.OBJECT,
                  properties: {
                    estimatedViews: { type: Type.STRING },
                    estimatedClicks: { type: Type.STRING },
                    estimatedConversions: { type: Type.STRING },
                    targetCpa: { type: Type.STRING },
                  },
                  required: [
                    "estimatedViews",
                    "estimatedClicks",
                    "estimatedConversions",
                    "targetCpa",
                  ],
                },
                suggestedBrief: {
                  type: Type.STRING,
                  description: "Ready-to-paste campaign brief for verified agaseke.me creators (max 45 words).",
                },
              },
              required: [
                "recommendedTitle",
                "primaryFormat",
                "summary",
                "budgetSplit",
                "creatorMix",
                "contentAngles",
                "projectedMetrics",
                "suggestedBrief",
              ],
            },
          },
        })
      );

      const text = (response.text ?? "").trim();
      if (!text) {
        res.status(502).json({ error: "Empty response returned from AI planner." });
        return;
      }

      const plan = JSON.parse(text);
      res.json({ plan });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. AI Live Performance Optimizer
  app.post("/api/ai/optimize", async (req, res) => {
    try {
      const { scopeLabel, metricsSummary, campaigns } = req.body ?? {};
      if (!metricsSummary) {
        res.status(400).json({ error: "Missing campaign performance data." });
        return;
      }

      const ai = createGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: JSON.stringify({
            scope: String(scopeLabel || "Workspace"),
            summary: metricsSummary,
            campaigns: Array.isArray(campaigns) ? campaigns.slice(0, 8) : [],
          }),
          config: {
            systemInstruction:
              "You analyze real creator campaign data on Agaseke for Brands. Reference the actual numbers, campaign names, and creator formats supplied. Keep copy ultra-concise, direct, and executive-ready.",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING, description: "Sharp 8-12 word takeaway" },
                topSignal: { type: Type.STRING, description: "One concrete winning metric insight" },
                watchout: { type: Type.STRING, description: "One concrete bottleneck or waste point" },
                actions: {
                  type: Type.ARRAY,
                  description: "3 prioritized recommendations",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      priority: { type: Type.STRING, description: "High or Medium" },
                      action: { type: Type.STRING, description: "Short action (max 10 words)" },
                      expectedImpact: { type: Type.STRING, description: "Concrete quantified estimate" },
                      rationale: { type: Type.STRING, description: "Max 18 words" },
                    },
                    required: ["priority", "action", "expectedImpact", "rationale"],
                  },
                },
              },
              required: ["headline", "topSignal", "watchout", "actions"],
            },
          },
        })
      );

      const text = (response.text ?? "").trim();
      if (!text) {
        res.status(502).json({ error: "Empty response returned from optimizer." });
        return;
      }

      const optimization = JSON.parse(text);
      res.json({ optimization });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. AI Quick Brief Generator (used inside Create Campaign drawer)
  app.post("/api/ai/brief", async (req, res) => {
    try {
      const { title, type, goal, destinationUrl } = req.body ?? {};
      if (!title || typeof title !== "string" || !title.trim()) {
        res.status(400).json({ error: "Enter a campaign title first." });
        return;
      }

      const ai = createGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: [
            `Campaign Title: ${title.trim().slice(0, 120)}`,
            `Format: ${String(type || "video")}`,
            `Goal: ${String(goal || "drive engagement and tracked clicks")}`,
            destinationUrl ? `Tracked Link URL: ${String(destinationUrl).slice(0, 200)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          config: {
            systemInstruction:
              "Write a crisp, practical creator brief for verified agaseke.me creators. Return plain JSON with a short summary (max 35 words) and 3 concise deliverable bullet strings (max 10 words each).",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                brief: { type: Type.STRING },
                deliverables: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ["brief", "deliverables"],
            },
          },
        })
      );

      const text = (response.text ?? "").trim();
      res.json(JSON.parse(text || "{}"));
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === "true";
    if (disableHmr) {
      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript");
        res.send(`
const sheetsMap = new Map();
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext(moduleUrl) {
  return {
    id: moduleUrl,
    data: {},
    accept() {},
    acceptExports() {},
    acceptDeps() {},
    prune() {},
    dispose() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const parsed = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${parsed.search ? "&" + parsed.search.slice(1) : ""}\${parsed.hash || ""}\`;
}
`);
      });
    }
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: "spa",
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req, res) => {
      const indexHtml = path.join(distPath, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found. Run npm run build first.");
      }
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Agaseke for Brands running at http://localhost:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      void (viteServer ? viteServer.close() : Promise.resolve()).finally(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
