import { sendViaAmazonSes } from "./aws-sigv4";

export interface Env {
  MEDIA_BUCKET: R2Bucket;
  LINKS_KV: KVNamespace;
  EMAIL_QUEUE?: Queue<EmailQueueJob>;
  CLICK_EVENTS_QUEUE?: Queue<ClickEventJob>;
  APP_DOMAIN: string;
  SHORTLINK_DOMAIN: string;
  AWS_SES_REGION: string;
  SES_FROM_EMAIL: string;
  R2_PUBLIC_BASE_URL: string;
  WORKER_SHARED_SECRET: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  TURNSTILE_SECRET_KEY?: string;
}

interface EmailQueueJob {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  category: string;
  brandUsername?: string;
  companyName?: string;
  replyToEmail?: string;
}

interface ClickEventJob {
  code: string;
  slug: string;
  campaignId: string;
  creatorId: string;
  brandId: string;
  country: string;
  referer: string;
  timestamp: string;
}

interface LinkKvRecord {
  destinationUrl: string;
  campaignId: string;
  creatorId: string;
  brandId: string;
  slug: string;
  active: boolean;
}

const ALLOWED_UPLOAD_MIME_PREFIXES = ["image/", "video/", "application/pdf"];
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorizedServerCall(request: Request, env: Env): boolean {
  const token = request.headers.get("x-agaseke-worker-secret") || "";
  if (!env.WORKER_SHARED_SECRET || !token) return false;
  return timingSafeEqual(token, env.WORKER_SHARED_SECRET);
}

function sanitizeKeySegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

function resolveBrandFromEmail(
  env: Env,
  brandUsername?: string,
  companyName?: string
): string {
  const rawUser = (brandUsername || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 50);
  if (!/^[a-z0-9][a-z0-9._-]{1,48}[a-z0-9]$/.test(rawUser)) {
    return env.SES_FROM_EMAIL;
  }
  const safeCompany = (companyName || rawUser)
    .replace(/[\r\n"<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  const domain = "brands.agaseke.me";
  return safeCompany ? `"${safeCompany}" <${rawUser}@${domain}>` : `${rawUser}@${domain}`;
}

function sanitizeReplyTo(replyToEmail?: string): string | undefined {
  if (!replyToEmail || /[\r\n]/.test(replyToEmail)) return undefined;
  const trimmed = replyToEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return undefined;
  return trimmed.slice(0, 160);
}

function isBotTraffic(request: Request): boolean {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  if (!ua) return true;
  return /(bot|crawler|spider|headless|curl|wget|python-requests|slurp|facebookexternalhit)/.test(
    ua
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // Health check
    if (pathname === "/health" && request.method === "GET") {
      return Response.json({ ok: true, service: "agaseke-edge-worker" });
    }

    // ---------------------------------------------------------
    // 1. Edge Tracking Link Redirect (agsk.me/r/:slug/:code)
    // ---------------------------------------------------------
    const linkMatch = pathname.match(/^\/r\/([a-z0-9-]+)\/([a-zA-Z0-9_-]+)$/);
    if (linkMatch && request.method === "GET") {
      const [, slug, code] = linkMatch;
      const raw = await env.LINKS_KV.get(`link:${code}`);
      if (!raw) {
        return new Response("Tracking link not found", { status: 404 });
      }
      const record = JSON.parse(raw) as LinkKvRecord;
      if (!record.active) {
        return new Response("Campaign link is paused", { status: 410 });
      }

      if (!isBotTraffic(request) && env.CLICK_EVENTS_QUEUE) {
        const cf = (request as Request & { cf?: { country?: string } }).cf;
        ctx.waitUntil(
          env.CLICK_EVENTS_QUEUE.send({
            code,
            slug,
            campaignId: record.campaignId,
            creatorId: record.creatorId,
            brandId: record.brandId,
            country: cf?.country || "Unknown",
            referer: request.headers.get("referer") || "direct",
            timestamp: new Date().toISOString(),
          })
        );
      }

      return Response.redirect(record.destinationUrl, 302);
    }

    // ---------------------------------------------------------
    // 2. Public R2 Media Delivery (GET /r2/media/:key+)
    // ---------------------------------------------------------
    if (pathname.startsWith("/r2/media/") && request.method === "GET") {
      const key = decodeURIComponent(pathname.slice("/r2/media/".length));
      if (!key || key.includes("..")) {
        return new Response("Invalid key", { status: 400 });
      }
      const object = await env.MEDIA_BUCKET.get(key);
      if (!object) {
        return new Response("Not found", { status: 404 });
      }
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);
      headers.set("cache-control", "public, max-age=31536000, immutable");
      return new Response(object.body, { headers });
    }

    // ---------------------------------------------------------
    // Authenticated Server-to-Worker Routes below
    // ---------------------------------------------------------
    if (!isAuthorizedServerCall(request, env)) {
      return Response.json({ error: "Unauthorized worker call" }, { status: 401 });
    }

    // 3. Upload Campaign Asset / Deliverable to Cloudflare R2
    if (pathname === "/r2/upload" && request.method === "PUT") {
      const brandId = sanitizeKeySegment(request.headers.get("x-brand-id") || "shared");
      const folder = sanitizeKeySegment(request.headers.get("x-folder") || "campaign-assets");
      const filename = sanitizeKeySegment(request.headers.get("x-file-name") || `asset-${Date.now()}`);
      const contentType = request.headers.get("content-type") || "application/octet-stream";
      const contentLength = Number(request.headers.get("content-length") || "0");

      if (!ALLOWED_UPLOAD_MIME_PREFIXES.some((prefix) => contentType.startsWith(prefix))) {
        return Response.json({ error: "Unsupported file MIME type" }, { status: 415 });
      }
      if (contentLength > MAX_UPLOAD_BYTES) {
        return Response.json({ error: "File exceeds 100 MB limit" }, { status: 413 });
      }

      const key = `${brandId}/${folder}/${Date.now()}-${filename}`;
      await env.MEDIA_BUCKET.put(key, request.body, {
        httpMetadata: { contentType },
        customMetadata: { brandId, folder, uploadedAt: new Date().toISOString() },
      });

      const baseUrl = env.R2_PUBLIC_BASE_URL.replace(/\/$/, "");
      return Response.json({
        key,
        mediaUrl: `${baseUrl}/r2/media/${encodeURIComponent(key)}`,
        contentType,
        storage: "cloudflare-r2",
      });
    }

    // 4. Send Transactional Email via Amazon SES (direct or queued)
    if (pathname === "/email/send" && request.method === "POST") {
      const body = (await request.json()) as Partial<EmailQueueJob>;
      if (!body.toEmail || !body.subject || !body.textBody) {
        return Response.json({ error: "Missing email parameters" }, { status: 400 });
      }
      const fromEmail = resolveBrandFromEmail(env, body.brandUsername, body.companyName);
      const replyToEmail = sanitizeReplyTo(body.replyToEmail);

      if (url.searchParams.get("async") === "true" && env.EMAIL_QUEUE) {
        await env.EMAIL_QUEUE.send({
          toEmail: body.toEmail,
          subject: body.subject,
          textBody: body.textBody,
          htmlBody: body.htmlBody,
          category: body.category || "notification",
          brandUsername: body.brandUsername,
          companyName: body.companyName,
          replyToEmail,
        });
        return Response.json({ queued: true, provider: "amazon-ses-queue", fromEmail });
      }

      const result = await sendViaAmazonSes({
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        region: env.AWS_SES_REGION,
        fromEmail,
        replyToEmail,
        toEmail: body.toEmail,
        subject: body.subject,
        textBody: body.textBody,
        htmlBody: body.htmlBody,
      });

      return Response.json({
        sent: true,
        messageId: result.messageId,
        fromEmail,
        provider: "amazon-ses",
      });
    }

    // 5. Sync Unique Tracking Link into Cloudflare KV
    if (pathname === "/links/sync" && request.method === "POST") {
      const body = (await request.json()) as Partial<LinkKvRecord & { code: string }>;
      if (!body.code || !body.destinationUrl || !body.campaignId || !body.creatorId) {
        return Response.json({ error: "Invalid tracking link payload" }, { status: 400 });
      }
      await env.LINKS_KV.put(
        `link:${body.code}`,
        JSON.stringify({
          destinationUrl: body.destinationUrl,
          campaignId: body.campaignId,
          creatorId: body.creatorId,
          brandId: body.brandId || "",
          slug: body.slug || "",
          active: body.active !== false,
        } satisfies LinkKvRecord)
      );
      return Response.json({ synced: true, code: body.code });
    }

    // 6. Verify Cloudflare Turnstile Token
    if (pathname === "/turnstile/verify" && request.method === "POST") {
      const body = (await request.json()) as { token?: string; ip?: string };
      if (!env.TURNSTILE_SECRET_KEY || !body.token) {
        return Response.json({ success: false, error: "Missing Turnstile token" }, { status: 400 });
      }
      const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: env.TURNSTILE_SECRET_KEY,
          response: body.token,
          remoteip: body.ip,
        }),
      });
      const verifyData = await verifyRes.json();
      return Response.json(verifyData);
    }

    return new Response("Not found", { status: 404 });
  },

  async queue(batch: MessageBatch<EmailQueueJob | ClickEventJob>, env: Env): Promise<void> {
    if (batch.queue === "agaseke-ses-emails") {
      for (const msg of batch.messages) {
        const job = msg.body as EmailQueueJob;
        try {
          await sendViaAmazonSes({
            accessKeyId: env.AWS_ACCESS_KEY_ID,
            secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
            region: env.AWS_SES_REGION,
            fromEmail: resolveBrandFromEmail(env, job.brandUsername, job.companyName),
            replyToEmail: sanitizeReplyTo(job.replyToEmail),
            toEmail: job.toEmail,
            subject: job.subject,
            textBody: job.textBody,
            htmlBody: job.htmlBody,
          });
          msg.ack();
        } catch {
          msg.retry();
        }
      }
      return;
    }

    if (batch.queue === "agaseke-link-clicks") {
      // Batch click events for downstream Firestore / Analytics Engine aggregation
      for (const msg of batch.messages) {
        msg.ack();
      }
    }
  },

  async scheduled(_controller: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Hourly cron hook for refreshing creator post metrics (YouTube / Instagram / TikTok / X)
  },
};
