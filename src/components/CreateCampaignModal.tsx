import React, { useEffect, useState } from "react";
import { Loader2, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { uploadFileToR2 } from "../lib/edgeClient";
import type {
  Campaign,
  CampaignDraftPrefill,
  CampaignType,
  CampaignVisibility,
} from "../types";

interface CreateCampaignModalProps {
  open: boolean;
  prefill?: CampaignDraftPrefill | null;
  onClose: () => void;
  onCreated: (campaignId: string) => void;
}

export function CreateCampaignModal({
  open,
  prefill,
  onClose,
  onCreated,
}: CreateCampaignModalProps) {
  const { state, createCampaign, logCustomActivity } = useApp();
  const [title, setTitle] = useState("");
  const [type, setType] = useState<CampaignType>("video");
  const [visibility, setVisibility] = useState<CampaignVisibility>("public");
  const [objective, setObjective] = useState<Campaign["objective"]>("Conversions");
  const [budget, setBudget] = useState("4000");
  const [payoutModel, setPayoutModel] = useState<Campaign["payoutModel"]>("per_deliverable");
  const [payoutRate, setPayoutRate] = useState("350");
  const [destinationUrl, setDestinationUrl] = useState(
    `https://${state.account.domain || "brands.agaseke.me"}/promo`
  );
  const [brief, setBrief] = useState("");
  const [deliverablesText, setDeliverablesText] = useState(
    "1 published deliverable matching brand guidelines\nInclude assigned unique agsk.me link\nSubmit live post URL for verification"
  );
  const [startDate, setStartDate] = useState("2026-12-05");
  const [endDate, setEndDate] = useState("2027-01-15");
  const [selectedCreators, setSelectedCreators] = useState<string[]>([]);
  const [assetUrls, setAssetUrls] = useState<string[]>([]);
  const [uploadingAssets, setUploadingAssets] = useState(false);
  const [assetError, setAssetError] = useState("");
  const [error, setError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    if (open) {
      setTitle(prefill?.title ?? "");
      setType(prefill?.type ?? "video");
      setObjective(prefill?.objective ?? "Conversions");
      setBudget(prefill?.budget ? String(prefill.budget) : "4000");
      setBrief(prefill?.brief ?? "");
      setPayoutModel(prefill?.type === "link" ? "per_click" : "per_deliverable");
      setPayoutRate(prefill?.type === "link" ? "0.45" : "350");
      setSelectedCreators([]);
      setAssetUrls([]);
      setAssetError("");
      setError("");
      setAiError("");
    }
  }, [open, prefill]);

  if (!open) return null;

  const handleTypeChange = (nextType: CampaignType) => {
    setType(nextType);
    if (nextType === "link") {
      setPayoutModel("per_click");
      setPayoutRate("0.45");
    } else if (payoutModel === "per_click") {
      setPayoutModel("per_deliverable");
      setPayoutRate(nextType === "video" ? "400" : "250");
    }
  };

  const toggleCreator = (id: string) => {
    setSelectedCreators((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDraftWithAi = async () => {
    if (!title.trim()) {
      setAiError("Enter a campaign title first.");
      return;
    }
    setAiLoading(true);
    setAiError("");
    try {
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          type,
          goal: objective,
          destinationUrl: destinationUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data?.error || "Unable to draft brief.");
        return;
      }
      if (data.brief) setBrief(data.brief);
      if (Array.isArray(data.deliverables) && data.deliverables.length > 0) {
        setDeliverablesText(data.deliverables.join("\n"));
      }
      logCustomActivity("ai", "AI brief drafted", title.trim(), `Generated ${type} campaign brief.`);
    } catch {
      setAiError("Network error calling AI service.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleUploadAssets = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingAssets(true);
    setAssetError("");
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const res = await uploadFileToR2(file, state.account.id, "campaign-assets");
        uploaded.push(res.mediaUrl);
      }
      setAssetUrls((prev) => [...prev, ...uploaded]);
      logCustomActivity(
        "campaigns",
        "Campaign assets uploaded",
        title.trim() || "New campaign",
        `Uploaded ${uploaded.length} asset(s) to Cloudflare R2.`
      );
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingAssets(false);
      e.target.value = "";
    }
  };

  const handleSave = (status: "active" | "draft") => {
    if (title.trim().length < 3) {
      setError("Enter a campaign title (at least 3 characters).");
      return;
    }
    const numBudget = Number(budget);
    const numRate = Number(payoutRate);
    if (!Number.isFinite(numBudget) || numBudget <= 0) {
      setError("Enter a valid positive budget.");
      return;
    }
    if (!Number.isFinite(numRate) || numRate <= 0) {
      setError("Enter a valid payout rate.");
      return;
    }
    if (type === "link" && !destinationUrl.trim().startsWith("http")) {
      setError("Enter a valid destination URL starting with https://.");
      return;
    }
    if (brief.trim().length < 10) {
      setError("Write a short brief (at least 10 characters).");
      return;
    }

    const created = createCampaign({
      title,
      type,
      visibility,
      objective,
      budget: numBudget,
      payoutModel,
      payoutRate: numRate,
      destinationUrl,
      brief,
      deliverables: deliverablesText
        .split("\n")
        .map((line) => line.replace(/^[-•\d.)\s]+/, "").trim())
        .filter(Boolean),
      assetUrls,
      startDate,
      endDate,
      status,
      initialCreatorIds: selectedCreators,
    });
    onClose();
    onCreated(created.id);
  };

  const verifiedCreators = state.creators.filter((c) => c.verified);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-campaign-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl h-full bg-white border-l border-[#E5E5E5] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5]">
          <div>
            <h2
              id="create-campaign-title"
              className="font-display text-lg font-semibold tracking-tight text-[#0A0A0A]"
            >
              New campaign
            </h2>
            <p className="text-xs text-[#737373]">
              Every enrolled creator receives a unique agsk.me tracking link.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-md text-[#737373] hover:text-[#0A0A0A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div>
            <label htmlFor="cmp-title" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Campaign title
            </label>
            <input
              id="cmp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Holiday Cashless Checkout Push"
              className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          {/* Campaign Type: Video / Photo / Link */}
          <div>
            <span className="block text-xs font-medium text-[#0A0A0A] mb-1.5">Campaign format</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "video", label: "Video", hint: "Reels / Shorts" },
                  { id: "photo", label: "Photo", hint: "Stills / Carousels" },
                  { id: "link", label: "Link", hint: "Unique URL share" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTypeChange(item.id)}
                  className={`rounded-md border p-3 text-left transition-colors ${
                    type === item.id
                      ? "border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]"
                      : "border-[#E5E5E5] bg-white hover:border-[#A3A3A3]"
                  }`}
                >
                  <p className="text-sm font-medium text-[#0A0A0A]">{item.label}</p>
                  <p className="text-[11px] text-[#737373] mt-0.5">{item.hint}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Visibility & Objective */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cmp-vis" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Visibility
              </label>
              <select
                id="cmp-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as CampaignVisibility)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              >
                <option value="public">Public on agaseke.me</option>
                <option value="invite_only">Invite-only</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-obj" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Objective
              </label>
              <select
                id="cmp-obj"
                value={objective}
                onChange={(e) => setObjective(e.target.value as Campaign["objective"])}
                className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              >
                <option value="Awareness">Awareness</option>
                <option value="Traffic">Traffic</option>
                <option value="Conversions">Conversions</option>
                <option value="Product Launch">Product Launch</option>
              </select>
            </div>
          </div>

          {/* Budget & Payout */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="cmp-budget" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Budget (USD)
              </label>
              <input
                id="cmp-budget"
                type="number"
                min={50}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-sm tabular-nums text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cmp-model" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Payout model
              </label>
              <select
                id="cmp-model"
                value={payoutModel}
                onChange={(e) => setPayoutModel(e.target.value as Campaign["payoutModel"])}
                className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              >
                <option value="per_deliverable">Per post</option>
                <option value="per_click">Per click</option>
                <option value="per_conversion">Per sale</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-rate" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Rate (USD)
              </label>
              <input
                id="cmp-rate"
                type="number"
                step="0.05"
                min={0.05}
                value={payoutRate}
                onChange={(e) => setPayoutRate(e.target.value)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-sm tabular-nums text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>

          {/* Tracked destination URL */}
          <div>
            <label htmlFor="cmp-url" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Destination URL {type === "link" ? "(required)" : "(for unique creator link)"}
            </label>
            <input
              id="cmp-url"
              type="url"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://yourcompany.com/offer"
              className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cmp-start" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Start date
              </label>
              <input
                id="cmp-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cmp-end" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                End date
              </label>
              <input
                id="cmp-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>

          {/* Brief + AI Helper */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="cmp-brief" className="text-xs font-medium text-[#0A0A0A]">
                Creator brief
              </label>
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleDraftWithAi}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] disabled:opacity-50"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {aiLoading ? "Drafting..." : "Draft with AI"}
              </button>
            </div>
            <textarea
              id="cmp-brief"
              rows={3}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Explain what creators should publish, key talking points, and tone."
              className="w-full rounded-md border border-[#E5E5E5] p-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none resize-none"
            />
            {aiError && <p className="mt-1 text-xs text-[#B91C1C]">{aiError}</p>}
          </div>

          <div>
            <label htmlFor="cmp-deliv" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Deliverables (one per line)
            </label>
            <textarea
              id="cmp-deliv"
              rows={3}
              value={deliverablesText}
              onChange={(e) => setDeliverablesText(e.target.value)}
              className="w-full rounded-md border border-[#E5E5E5] p-3 text-xs leading-relaxed text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none resize-none"
            />
          </div>

          {/* Cloudflare R2 Campaign Assets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-[#0A0A0A]">
                Brand kit &amp; media assets (Cloudflare R2)
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)] cursor-pointer">
                {uploadingAssets ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingAssets ? "Uploading..." : "Upload files"}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,application/pdf"
                  disabled={uploadingAssets}
                  onChange={handleUploadAssets}
                  className="sr-only"
                />
              </label>
            </div>
            {assetError && <p className="text-xs text-[#B91C1C] mb-1.5">{assetError}</p>}
            {assetUrls.length > 0 && (
              <ul className="rounded-md border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
                {assetUrls.map((url, idx) => (
                  <li
                    key={`${url}_${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-[#525252] truncate">{url}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAssetUrls((prev) => prev.filter((_, index) => index !== idx))
                      }
                      aria-label="Remove uploaded asset"
                      className="text-[#737373] hover:text-[#B91C1C] p-0.5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Optional pre-assign verified creators (auto generates unique tracking links) */}
          <div>
            <span className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Pre-invite creators &amp; generate links ({selectedCreators.length} selected)
            </span>
            <div className="max-h-36 overflow-y-auto rounded-md border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
              {verifiedCreators.map((cr) => {
                const checked = selectedCreators.includes(cr.id);
                return (
                  <label
                    key={cr.id}
                    className="flex items-center justify-between px-3 py-2 text-xs hover:bg-[#FAFAFA] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCreator(cr.id)}
                        className="accent-[var(--brand-primary)]"
                      />
                      <span className="font-medium text-[#0A0A0A]">{cr.name}</span>
                      <span className="font-mono text-[#737373]">@{cr.handle}</span>
                    </span>
                    <span className="text-[#737373]">{cr.primaryPlatform}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#525252] hover:text-[#0A0A0A]"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave("draft")}
              className="rounded-md border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap"
            >
              Save draft
            </button>
            <button
              type="button"
              onClick={() => handleSave("active")}
              className="rounded-md bg-[var(--brand-primary)] px-4 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors whitespace-nowrap"
            >
              Publish campaign
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
