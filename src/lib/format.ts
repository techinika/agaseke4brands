export function formatNumber(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 10_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatExact(value: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatCurrency(value: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return iso;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "campaign";
}

export function generateLinkCode(handle: string): string {
  const clean = handle.replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 5) || "cr";
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${clean}${suffix}`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadInvoiceReceipt(params: {
  id: string;
  date: string;
  description: string;
  amount: number;
  status: string;
  method: string;
  companyName: string;
  brandUsername?: string;
  billingAddress: string;
  taxId: string;
  email: string;
}): void {
  const issuerHeader = params.companyName.toUpperCase();
  const senderDomain = params.brandUsername
    ? `${params.brandUsername}@brands.agaseke.me`
    : "brands.agaseke.me";
  const content = [
    `${issuerHeader} — CREATOR PORTAL RECEIPT`,
    `${senderDomain} | ${params.billingAddress || "Kigali, Rwanda"}`,
    "================================================",
    `Invoice ID:      ${params.id}`,
    `Issue Date:      ${formatShortDate(params.date)}`,
    `Status:          ${params.status.toUpperCase()}`,
    `Payment Method:  ${params.method}`,
    "------------------------------------------------",
    `Account:         ${params.companyName}`,
    `Email:           ${params.email}`,
    `Address:         ${params.billingAddress}`,
    `Tax ID / TIN:    ${params.taxId}`,
    "------------------------------------------------",
    "ITEM                                      AMOUNT",
    `${params.description.padEnd(40)} ${formatCurrency(params.amount, 2)}`,
    "------------------------------------------------",
    `TOTAL PAID:                              ${formatCurrency(params.amount, 2)}`,
    "================================================",
    `Issued via ${params.companyName} creator workspace.`,
  ].join("\n");

  const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${params.id}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
