import type { BrandAccount } from "../types";
import {
  formatBrandFromHeader,
  formatBrandSenderEmail,
  getBrandInitials,
  isSafeLogoUrl,
  resolveBrandTheme,
  sanitizeCompanyDisplayName,
} from "./brandKit";

export interface BrandedEmailPayload {
  brandUsername: string;
  companyName: string;
  replyToEmail: string;
  fromHeader: string;
  senderEmail: string;
  textBody: string;
  htmlBody: string;
}

export interface BrandedEmailInput {
  account: BrandAccount;
  recipientName?: string;
  eyebrow?: string;
  heading: string;
  intro: string;
  details?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  closingNote?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isSafeHttpLink(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function buildBrandedEmail(input: BrandedEmailInput): BrandedEmailPayload {
  const { account, recipientName, eyebrow, heading, intro, details, ctaLabel, ctaUrl, closingNote } =
    input;

  const companyName = sanitizeCompanyDisplayName(account.companyName);
  const senderEmail = formatBrandSenderEmail(account.username);
  const fromHeader = formatBrandFromHeader(companyName, account.username);
  const replyToEmail = (account.replyToEmail || account.email || senderEmail).trim();
  const theme = resolveBrandTheme(account);
  const initials = getBrandInitials(companyName);

  const safeLogoUrl =
    account.logoUrl && isSafeLogoUrl(account.logoUrl)
      ? account.logoUrl.startsWith("/") && typeof window !== "undefined"
        ? `${window.location.origin}${account.logoUrl}`
        : account.logoUrl
      : undefined;

  const safeCtaUrl = ctaUrl && isSafeHttpLink(ctaUrl) ? ctaUrl : undefined;

  const detailsLines = (details || [])
    .filter((d) => d.label && d.value)
    .map((d) => `${d.label}: ${d.value}`);

  const textParts = [
    recipientName ? `Hi ${recipientName},` : "Hello,",
    "",
    heading,
    "",
    intro,
    detailsLines.length > 0 ? `\n${detailsLines.join("\n")}` : "",
    safeCtaUrl && ctaLabel ? `\n${ctaLabel}: ${safeCtaUrl}` : "",
    closingNote ? `\n${closingNote}` : "",
    "",
    `— ${companyName}`,
    account.tagline ? account.tagline : "",
    `Sent by ${companyName} <${senderEmail}>${replyToEmail ? ` · Reply to ${replyToEmail}` : ""}`,
  ].filter((part) => part !== "");

  const logoBlock =
    safeLogoUrl && /^https?:\/\//i.test(safeLogoUrl)
      ? `<img src="${escapeHtml(safeLogoUrl)}" alt="${escapeHtml(companyName)}" width="36" height="36" style="display:block;width:36px;height:36px;border-radius:6px;object-fit:cover;border:1px solid #E5E5E5;" />`
      : `<div style="width:36px;height:36px;border-radius:6px;background-color:${theme.primary};color:${theme.foreground};font-family:Arial,sans-serif;font-weight:700;font-size:14px;line-height:36px;text-align:center;">${escapeHtml(initials)}</div>`;

  const detailsRows =
    details && details.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border:1px solid #E5E5E5;border-radius:6px;background-color:#FAFAFA;">
          ${details
            .filter((d) => d.label && d.value)
            .map(
              (d, idx) => `<tr>
                <td style="padding:10px 14px;font-family:Arial,sans-serif;font-size:12px;color:#737373;${idx > 0 ? "border-top:1px solid #EAEAEA;" : ""}">${escapeHtml(d.label)}</td>
                <td align="right" style="padding:10px 14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:600;color:#0A0A0A;${idx > 0 ? "border-top:1px solid #EAEAEA;" : ""}">${escapeHtml(d.value)}</td>
              </tr>`
            )
            .join("")}
        </table>`
      : "";

  const ctaBlock =
    safeCtaUrl && ctaLabel
      ? `<div style="margin:24px 0 8px 0;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:11px 20px;border-radius:6px;background-color:${theme.primary};color:${theme.foreground};font-family:Arial,sans-serif;font-size:13px;font-weight:600;text-decoration:none;">
            ${escapeHtml(ctaLabel)}
          </a>
        </div>`
      : "";

  const htmlBody = `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background-color:#FAFAFA;font-family:Arial,Helvetica,sans-serif;color:#0A0A0A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5E5E5;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="height:4px;background-color:${theme.primary};font-size:0;line-height:0;">&nbsp;</td>
      </tr>
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #F0F0F0;">
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="vertical-align:middle;padding-right:12px;">${logoBlock}</td>
              <td style="vertical-align:middle;">
                <div style="font-size:15px;font-weight:700;color:#0A0A0A;line-height:1.25;">${escapeHtml(companyName)}</div>
                <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#737373;margin-top:2px;">${escapeHtml(senderEmail)}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          ${eyebrow ? `<div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:${theme.primary};margin-bottom:8px;">${escapeHtml(eyebrow)}</div>` : ""}
          <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;font-weight:700;color:#0A0A0A;">${escapeHtml(heading)}</h1>
          ${recipientName ? `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#262626;">Hi ${escapeHtml(recipientName)},</p>` : ""}
          <p style="margin:0;font-size:14px;line-height:1.65;color:#404040;">${escapeHtml(intro)}</p>
          ${detailsRows}
          ${ctaBlock}
          ${closingNote ? `<p style="margin:18px 0 0 0;font-size:12px;line-height:1.55;color:#737373;">${escapeHtml(closingNote)}</p>` : ""}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;background-color:#FAFAFA;border-top:1px solid #F0F0F0;font-size:11px;line-height:1.5;color:#737373;">
          <strong style="color:#0A0A0A;">${escapeHtml(companyName)}</strong>
          ${account.tagline ? ` · ${escapeHtml(account.tagline)}` : ""}
          <br />
          Sent from <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(senderEmail)}</span>
          ${replyToEmail ? ` · Replies go to ${escapeHtml(replyToEmail)}` : ""}
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    brandUsername: account.username,
    companyName,
    replyToEmail,
    fromHeader,
    senderEmail,
    textBody: textParts.join("\n"),
    htmlBody,
  };
}
