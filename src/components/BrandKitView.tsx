import React, { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Mail, Send, Trash2, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";
import { uploadFileToR2 } from "../lib/edgeClient";
import {
  BRAND_COLOR_PRESETS,
  BRAND_EMAIL_DOMAIN,
  DEFAULT_BRAND_COLOR,
  formatBrandFromHeader,
  formatBrandSenderEmail,
  isSafeLogoUrl,
  normalizeHexColor,
  resolveBrandTheme,
  sanitizeBrandUsername,
  sanitizeCompanyDisplayName,
} from "../lib/brandKit";
import { BrandLogo } from "./BrandMark";

type PreviewTemplate = "invite" | "approval" | "accepted";

export function BrandKitView() {
  const { state, updateBrandKit, sendBrandedTestEmail, notify } = useApp();
  const { account } = state;

  const [companyName, setCompanyName] = useState(account.companyName);
  const [username, setUsername] = useState(account.username);
  const [replyToEmail, setReplyToEmail] = useState(account.replyToEmail || account.email);
  const [tagline, setTagline] = useState(account.tagline || "");
  const [logoUrl, setLogoUrl] = useState(account.logoUrl || "");
  const [primaryColor, setPrimaryColor] = useState(account.primaryColor || DEFAULT_BRAND_COLOR);
  const [secondaryColor, setSecondaryColor] = useState(account.secondaryColor || "#0A0A0A");

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [formError, setFormError] = useState("");

  // Live email preview & test dispatch state
  const [previewKind, setPreviewKind] = useState<PreviewTemplate>("invite");
  const [testEmailTo, setTestEmailTo] = useState(account.email);
  const [sendingTest, setSendingTest] = useState(false);
  const [lastTestResult, setLastTestResult] = useState<{
    fromEmail: string;
    messageId: string;
    queuedLocalPreview?: boolean;
  } | null>(null);

  useEffect(() => {
    setCompanyName(account.companyName);
    setUsername(account.username);
    setReplyToEmail(account.replyToEmail || account.email);
    setTagline(account.tagline || "");
    setLogoUrl(account.logoUrl || "");
    setPrimaryColor(account.primaryColor || DEFAULT_BRAND_COLOR);
    setSecondaryColor(account.secondaryColor || "#0A0A0A");
  }, [
    account.companyName,
    account.username,
    account.replyToEmail,
    account.email,
    account.tagline,
    account.logoUrl,
    account.primaryColor,
    account.secondaryColor,
  ]);

  const draftPreviewAccount = useMemo(() => {
    const safeName = sanitizeCompanyDisplayName(companyName || account.companyName);
    const safeUsername = sanitizeBrandUsername(username || safeName);
    const safePrimary = normalizeHexColor(primaryColor, DEFAULT_BRAND_COLOR);
    const safeSecondary = normalizeHexColor(secondaryColor, "#0A0A0A");
    return {
      ...account,
      companyName: safeName,
      username: safeUsername,
      logoUrl: logoUrl.trim() && isSafeLogoUrl(logoUrl.trim()) ? logoUrl.trim() : undefined,
      primaryColor: safePrimary,
      secondaryColor: safeSecondary,
      tagline: tagline.trim() || undefined,
      replyToEmail: replyToEmail.trim() || account.email,
    };
  }, [account, companyName, username, logoUrl, primaryColor, secondaryColor, tagline, replyToEmail]);

  const draftTheme = useMemo(
    () => resolveBrandTheme(draftPreviewAccount),
    [draftPreviewAccount]
  );

  const resolvedSenderEmail = formatBrandSenderEmail(draftPreviewAccount.username);
  const resolvedFromHeader = formatBrandFromHeader(
    draftPreviewAccount.companyName,
    draftPreviewAccount.username
  );

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setLogoError("");
    try {
      const res = await uploadFileToR2(file, account.id, "brand-logos");
      setLogoUrl(res.mediaUrl);
      notify("Brand logo uploaded.", "success");
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : "Failed to upload brand logo.");
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2) {
      setFormError("Company name must be at least 2 characters.");
      return;
    }
    if (logoUrl.trim() && !isSafeLogoUrl(logoUrl.trim())) {
      setFormError("Logo URL must be a valid https:// URL or uploaded brand logo.");
      return;
    }
    setFormError("");
    updateBrandKit({
      companyName,
      username,
      logoUrl: logoUrl.trim() || undefined,
      primaryColor: draftTheme.primary,
      secondaryColor: draftTheme.secondary,
      tagline: tagline.trim() || undefined,
      replyToEmail: replyToEmail.trim() || account.email,
    });
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = testEmailTo.trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      notify("Enter a valid recipient email for the test send.", "error");
      return;
    }
    setSendingTest(true);
    try {
      const res = await sendBrandedTestEmail(target, previewKind);
      setLastTestResult(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to dispatch test email.", "error");
    } finally {
      setSendingTest(false);
    }
  };

  const activeCampaign = state.campaigns[0];

  const previewCopy =
    previewKind === "approval"
      ? {
          eyebrow: "Deliverable Approved",
          heading: `Your submission for "${activeCampaign?.title || "Launch Campaign"}" is approved`,
          intro: `${draftPreviewAccount.companyName} approved your deliverable. Payout funds have been released to your creator wallet.`,
          details: [
            { label: "Campaign", value: activeCampaign?.title || "Launch Campaign" },
            { label: "Approved Payout", value: `$${activeCampaign?.payoutRate || 350}` },
            { label: "Sender Identity", value: resolvedSenderEmail },
          ],
          ctaLabel: "Open payout receipt",
        }
      : previewKind === "accepted"
      ? {
          eyebrow: "Application Accepted",
          heading: `You're enrolled in "${activeCampaign?.title || "Creator Campaign"}"`,
          intro: `${draftPreviewAccount.companyName} accepted your campaign pitch. Share your unique tracking link across your deliverables.`,
          details: [
            { label: "Campaign", value: activeCampaign?.title || "Creator Campaign" },
            {
              label: "Tracking Link",
              value: `agsk.me/r/${activeCampaign?.slug || "launch"}/demo99`,
            },
            { label: "Payout Rate", value: `$${activeCampaign?.payoutRate || 350}` },
          ],
          ctaLabel: "Open creator brief",
        }
      : {
          eyebrow: "Creator Partnership Invitation",
          heading: `${draftPreviewAccount.companyName} invited you to partner`,
          intro: `${draftPreviewAccount.companyName} uses Agaseke to share briefs, review creator deliverables, and send fast payouts. Accept your invite below.`,
          details: [
            { label: "Campaign", value: activeCampaign?.title || "Partner Program" },
            { label: "Invite Code", value: "INV-PREVIEW" },
            { label: "Sender Identity", value: resolvedSenderEmail },
          ],
          ctaLabel: "Accept creator invitation",
        };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E5E5] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
            Brand kit &amp; white-label identity
          </h1>
          <p className="mt-1 text-sm text-[#525252]">
            Customize your white-labeled portal and every outbound creator email sent from{" "}
            <span className="font-mono text-xs text-[#0A0A0A]">
              @{BRAND_EMAIL_DOMAIN}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-md border border-[#E5E5E5] bg-white px-3.5 py-2 shrink-0">
          <BrandLogo
            logoUrl={draftPreviewAccount.logoUrl}
            companyName={draftPreviewAccount.companyName}
            primaryColor={draftTheme.primary}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0A0A0A] truncate">
              {draftPreviewAccount.companyName}
            </p>
            <p className="font-mono text-[11px] text-[#737373] truncate">{resolvedSenderEmail}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Brand Kit Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-6 rounded-lg border border-[#E5E5E5] bg-white p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
              Workspace &amp; sender identity
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Changes apply live across your dashboard shell, charts, receipts, and creator emails.
            </p>
          </div>

          <div>
            <label htmlFor="bk-company" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Brand / company name
            </label>
            <input
              id="bk-company"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Kinya Pay & Roasters"
              className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bk-username" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Outbound email handle
            </label>
            <div className="flex">
              <input
                id="bk-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))}
                placeholder="kinyapay"
                className="w-full h-10 rounded-l-md border border-r-0 border-[#E5E5E5] px-3 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
              <span className="h-10 inline-flex items-center rounded-r-md border border-[#E5E5E5] bg-[#FAFAFA] px-3 font-mono text-xs text-[#525252] whitespace-nowrap">
                @{BRAND_EMAIL_DOMAIN}
              </span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-[#737373]">
              From header: {resolvedFromHeader}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="bk-replyto" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Reply-to inbox
              </label>
              <input
                id="bk-replyto"
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                placeholder="creators@company.com"
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bk-tagline" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Email footer tagline
              </label>
              <input
                id="bk-tagline"
                type="text"
                maxLength={140}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Tap-to-pay & specialty coffee in Kigali"
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>

          {/* Brand Logo */}
          <div className="pt-2 border-t border-[#F0F0F0] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#0A0A0A]">Brand logo</span>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0A0A0A] hover:text-[var(--brand-primary)] cursor-pointer">
                  {uploadingLogo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingLogo ? "Uploading..." : "Upload logo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingLogo}
                    onChange={handleUploadLogo}
                    className="sr-only"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl("")}
                    className="inline-flex items-center gap-1 text-xs text-[#737373] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <BrandLogo
                logoUrl={draftPreviewAccount.logoUrl}
                companyName={draftPreviewAccount.companyName}
                primaryColor={draftTheme.primary}
                size="lg"
              />
              <input
                type="url"
                aria-label="Brand logo URL"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://yourcompany.com/logo.png or upload image"
                className="flex-1 h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            {logoError && <p className="text-xs text-[#B91C1C]">{logoError}</p>}
          </div>

          {/* Primary Color */}
          <div className="pt-2 border-t border-[#F0F0F0] space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="bk-color-hex" className="text-xs font-medium text-[#0A0A0A]">
                Brand primary color
              </label>
              <span className="font-mono text-[11px] text-[#737373]">
                Button text auto-contrast: {draftTheme.foreground}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {BRAND_COLOR_PRESETS.map((preset) => {
                const selected = draftTheme.primary === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setPrimaryColor(preset.hex)}
                    title={`${preset.name} (${preset.hex})`}
                    aria-label={`Select ${preset.name}`}
                    className={`h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      selected
                        ? "border-[#0A0A0A] bg-[#FAFAFA] text-[#0A0A0A]"
                        : "border-[#E5E5E5] bg-white text-[#525252] hover:border-[#A3A3A3]"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-black/10"
                      style={{ backgroundColor: preset.hex }}
                    />
                    {preset.name}
                    {selected && <Check className="w-3 h-3 text-[#0A0A0A]" />}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2 rounded-md border border-[#E5E5E5] px-2.5 h-10">
                <input
                  type="color"
                  aria-label="Pick brand primary color"
                  value={draftTheme.primary}
                  onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                />
                <input
                  id="bk-color-hex"
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  placeholder="#0F766E"
                  className="w-full font-mono text-xs text-[#0A0A0A] focus:outline-none uppercase"
                />
              </div>
              <div className="flex items-center gap-2 rounded-md border border-[#E5E5E5] px-2.5 h-10">
                <input
                  type="color"
                  aria-label="Pick brand secondary color"
                  value={draftTheme.secondary}
                  onChange={(e) => setSecondaryColor(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                />
                <input
                  type="text"
                  aria-label="Secondary hex color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  placeholder="#0A0A0A"
                  className="w-full font-mono text-xs text-[#0A0A0A] focus:outline-none uppercase"
                />
              </div>
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {formError}
            </p>
          )}

          <div className="pt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-[#737373]">
              Preview updates live on save across the entire dashboard.
            </p>
            <button
              type="submit"
              className="h-10 rounded-md px-5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              style={{ backgroundColor: draftTheme.primary, color: draftTheme.foreground }}
            >
              Save brand kit
            </button>
          </div>
        </form>

        {/* Right: Live White-Label Email Preview + Test Dispatch */}
        <div className="xl:col-span-6 space-y-5">
          <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F0F0F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#737373]" />
                <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                  Outbound creator email preview
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1 w-fit">
                {(
                  [
                    { id: "invite", label: "Invite" },
                    { id: "accepted", label: "Accepted" },
                    { id: "approval", label: "Payout" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPreviewKind(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      previewKind === item.id
                        ? "bg-white text-[#0A0A0A] shadow-xs"
                        : "text-[#525252] hover:text-[#0A0A0A]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Email Envelope Metadata */}
            <div className="px-5 py-3 bg-[#FAFAFA] border-b border-[#F0F0F0] space-y-1 font-mono text-[11px] text-[#525252]">
              <p className="truncate">
                <span className="text-[#737373]">From: </span>
                <span className="text-[#0A0A0A] font-medium">{resolvedFromHeader}</span>
              </p>
              <p className="truncate">
                <span className="text-[#737373]">Reply-To: </span>
                <span>{draftPreviewAccount.replyToEmail}</span>
              </p>
            </div>

            {/* Branded Email Canvas */}
            <div className="p-5 sm:p-6 bg-[#FAFAFA]">
              <div className="mx-auto max-w-[480px] rounded-lg border border-[#E5E5E5] bg-white overflow-hidden shadow-xs">
                <div className="h-1 w-full" style={{ backgroundColor: draftTheme.primary }} />
                <div className="px-6 py-4 border-b border-[#F0F0F0] flex items-center gap-3">
                  <BrandLogo
                    logoUrl={draftPreviewAccount.logoUrl}
                    companyName={draftPreviewAccount.companyName}
                    primaryColor={draftTheme.primary}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                      {draftPreviewAccount.companyName}
                    </p>
                    <p className="font-mono text-[11px] text-[#737373] truncate">
                      {resolvedSenderEmail}
                    </p>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <p
                    className="font-mono text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: draftTheme.primary }}
                  >
                    {previewCopy.eyebrow}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#0A0A0A] leading-snug">
                    {previewCopy.heading}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#404040]">
                    Hi Kigali Creator, {previewCopy.intro}
                  </p>

                  <div className="rounded-md border border-[#E5E5E5] bg-[#FAFAFA] divide-y divide-[#EAEAEA] text-xs">
                    {previewCopy.details.map((row) => (
                      <div key={row.label} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-[#737373]">{row.label}</span>
                        <span className="font-mono font-medium text-[#0A0A0A] truncate">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-1">
                    <span
                      className="inline-block rounded-md px-4 py-2.5 text-xs font-semibold"
                      style={{ backgroundColor: draftTheme.primary, color: draftTheme.foreground }}
                    >
                      {previewCopy.ctaLabel}
                    </span>
                  </div>
                </div>

                <div className="px-6 py-3.5 bg-[#FAFAFA] border-t border-[#F0F0F0] text-[11px] text-[#737373] leading-relaxed">
                  <span className="font-semibold text-[#0A0A0A]">
                    {draftPreviewAccount.companyName}
                  </span>
                  {draftPreviewAccount.tagline ? ` · ${draftPreviewAccount.tagline}` : ""}
                  <br />
                  Sent from <span className="font-mono">{resolvedSenderEmail}</span> · Replies go to{" "}
                  {draftPreviewAccount.replyToEmail}
                </div>
              </div>
            </div>
          </div>

          {/* Send Test Email */}
          <form
            onSubmit={handleSendTest}
            className="rounded-lg border border-[#E5E5E5] bg-white p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-semibold text-[#0A0A0A]">
              Send test branded communication
            </h3>
            <p className="text-xs text-[#737373]">
              Dispatches the selected template via your saved{" "}
              <span className="font-mono text-[#0A0A0A]">
                {formatBrandSenderEmail(account.username)}
              </span>{" "}
              sender address.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                aria-label="Test email recipient"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="recipient@company.com"
                className="flex-1 h-10 rounded-md border border-[#E5E5E5] px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingTest}
                className="h-10 rounded-md bg-[#0A0A0A] px-4 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {sendingTest ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {sendingTest ? "Sending..." : "Send test email"}
              </button>
            </div>
            {lastTestResult && (
              <p className="font-mono text-[11px] text-[#15803D]">
                Dispatched as {lastTestResult.fromEmail} · ref {lastTestResult.messageId}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
