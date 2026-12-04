import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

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
  app.use(express.json({ limit: "1mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "agaseke-brands" });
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Agaseke for Brands running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
