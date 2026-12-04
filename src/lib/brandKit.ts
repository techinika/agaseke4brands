import type { BrandAccount } from "../types";

export const BRAND_EMAIL_DOMAIN = "brands.agaseke.me";
export const DEFAULT_BRAND_COLOR = "#0F766E";

export const BRAND_COLOR_PRESETS = [
  { name: "Forest Teal", hex: "#0F766E" },
  { name: "Crimson", hex: "#B91C1C" },
  { name: "Cobalt", hex: "#1D4ED8" },
  { name: "Signal Red", hex: "#FF0000" },
  { name: "Charcoal", hex: "#111827" },
  { name: "Amber Gold", hex: "#D97706" },
] as const;

export function sanitizeBrandUsername(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 50);

  if (cleaned.length >= 3 && /^[a-z0-9][a-z0-9._-]{1,48}[a-z0-9]$/.test(cleaned)) {
    return cleaned;
  }

  const alnum = cleaned.replace(/[^a-z0-9]/g, "");
  if (alnum.length >= 3) return alnum;
  return alnum ? `${alnum}hq`.padEnd(3, "x").slice(0, 12) : "brand";
}

export function formatBrandSenderEmail(username?: string): string {
  return `${sanitizeBrandUsername(username || "brand")}@${BRAND_EMAIL_DOMAIN}`;
}

export function sanitizeCompanyDisplayName(name?: string): string {
  const cleaned = (name || "Brand Partner")
    .replace(/[\r\n"<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "Brand Partner";
}

export function formatBrandFromHeader(companyName?: string, username?: string): string {
  const safeName = sanitizeCompanyDisplayName(companyName);
  const email = formatBrandSenderEmail(username);
  return `"${safeName}" <${email}>`;
}

export function normalizeHexColor(raw?: string, fallback = DEFAULT_BRAND_COLOR): string {
  const trimmed = (raw || "").trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function getContrastTextColor(hex: string): "#FFFFFF" | "#0A0A0A" {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.36 ? "#0A0A0A" : "#FFFFFF";
}

export function darkenHexColor(hex: string, factor = 0.16): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const dr = clamp(r * (1 - factor)).toString(16).padStart(2, "0");
  const dg = clamp(g * (1 - factor)).toString(16).padStart(2, "0");
  const db = clamp(b * (1 - factor)).toString(16).padStart(2, "0");
  return `#${dr}${dg}${db}`.toUpperCase();
}

export function hexToRgba(hex: string, alpha = 0.1): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isSafeLogoUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/api/r2/media/") || trimmed.startsWith("/src/assets/")) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getBrandInitials(companyName?: string): string {
  const words = (companyName || "Brand")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "BR";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
}

export function resolveBrandTheme(account: Pick<BrandAccount, "primaryColor" | "secondaryColor">) {
  const primary = normalizeHexColor(account.primaryColor, DEFAULT_BRAND_COLOR);
  const hover = darkenHexColor(primary, 0.16);
  const foreground = getContrastTextColor(primary);
  const soft = hexToRgba(primary, 0.09);
  const secondary = normalizeHexColor(account.secondaryColor, "#0A0A0A");
  return {
    primary,
    hover,
    foreground,
    soft,
    secondary,
  };
}
