export interface R2UploadResult {
  key: string;
  mediaUrl: string;
  contentType: string;
  storage: "cloudflare-r2" | "local-r2-preview";
}

export interface SesEmailResult {
  sent: boolean;
  queuedLocalPreview?: boolean;
  provider: string;
  messageId: string;
  fromEmail?: string;
  replyTo?: string;
}

export async function uploadFileToR2(
  file: File,
  brandId: string,
  folder: "campaign-assets" | "submission-proofs" | "brand-logos" = "campaign-assets"
): Promise<R2UploadResult> {
  const res = await fetch("/api/r2/upload", {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-brand-id": brandId,
      "x-folder": folder,
      "x-file-name": file.name,
    },
    body: file,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Failed to upload file to Cloudflare R2.");
  }
  return data as R2UploadResult;
}

export async function sendEmailViaWorker(params: {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  category: string;
  brandUsername?: string;
  companyName?: string;
  replyToEmail?: string;
}): Promise<SesEmailResult> {
  const res = await fetch("/api/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Failed to dispatch email via Amazon SES Worker.");
  }
  return data as SesEmailResult;
}

export async function syncTrackingLinkToEdge(params: {
  code: string;
  slug: string;
  destinationUrl: string;
  campaignId: string;
  creatorId: string;
  brandId: string;
  active: boolean;
}): Promise<void> {
  try {
    await fetch("/api/links/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
  } catch {
    // Non-blocking edge sync
  }
}

const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

export function isWorkEmail(email: string): boolean {
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2 || !parts[1]) return false;
  return !PERSONAL_EMAIL_DOMAINS.has(parts[1]);
}
