import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MousePointerClick,
  Pause,
  Play,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  downloadCsv,
  formatCurrency,
  formatExact,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
} from "../lib/format";
import { resolveBrandTheme } from "../lib/brandKit";
import { CreatorAvatar, ResilientImage } from "./BrandMark";
import type { SubmissionStatus } from "../types";

export type CampaignSubTab = "submissions" | "links" | "applications" | "analytics" | "brief";

interface CampaignDetailViewProps {
  campaignId: string;
  initialSubTab?: CampaignSubTab;
  onBack: () => void;
}

export function CampaignDetailView({
  campaignId,
  initialSubTab = "submissions",
  onBack,
}: CampaignDetailViewProps) {
  const {
    state,
    updateCampaignStatus,
    reviewSubmission,
    respondToApplication,
    generateTrackingLink,
    toggleTrackingLink,
    simulateLinkClick,
    notify,
  } = useApp();

  const brandTheme = resolveBrandTheme(state.account);
  const [subTab, setSubTab] = useState<CampaignSubTab>(initialSubTab);
  const [subStatusFilter, setSubStatusFilter] = useState<"all" | SubmissionStatus>("all");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [selectedCreatorForLink, setSelectedCreatorForLink] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, campaignId]);

  const campaign = state.campaigns.find((c) => c.id === campaignId);

  const submissions = useMemo(
    () => state.submissions.filter((s) => s.campaignId === campaignId),
    [state.submissions, campaignId]
  );

  const filteredSubmissions = useMemo(
    () =>
      subStatusFilter === "all"
        ? submissions
        : submissions.filter((s) => s.status === subStatusFilter),
    [submissions, subStatusFilter]
  );

  const links = useMemo(
    () => state.trackingLinks.filter((l) => l.campaignId === campaignId),
    [state.trackingLinks, campaignId]
  );

  const applications = useMemo(
    () => state.applications.filter((a) => a.campaignId === campaignId),
    [state.applications, campaignId]
  );

  const creatorsWithoutLink = useMemo(() => {
    const linkedIds = new Set(links.map((l) => l.creatorId));
    return state.creators.filter((c) => !linkedIds.has(c.id));
  }, [state.creators, links]);

  if (!campaign) {
    return (
      <div className="rounded-lg border border-[#E5E5E5] bg-white p-10 text-center">
        <p className="text-sm text-[#525252]">Campaign not found.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 text-sm font-medium text-[var(--brand-primary)]"
        >
          ← Back to campaigns
        </button>
      </div>
    );
  }

  const totalViews = submissions.reduce((s, x) => s + x.metrics.views, 0);
  const totalClicks = links.reduce((s, l) => s + l.clicks, 0);
  const totalConversions = links.reduce((s, l) => s + l.conversions, 0);
  const totalRevenue = links.reduce((s, l) => s + l.revenue, 0);
  const pendingSubCount = submissions.filter((s) => s.status === "pending").length;
  const pendingAppCount = applications.filter((a) => a.status === "pending").length;

  const handleCopy = (id: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(id);
    notify("Copied unique tracking link.");
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handleIssueLink = () => {
    if (!selectedCreatorForLink) return;
    generateTrackingLink(campaign.id, selectedCreatorForLink);
    setSelectedCreatorForLink("");
  };

  const handleExportCsv = () => {
    downloadCsv(
      `${campaign.slug}-report.csv`,
      ["Creator", "Handle", "Tracking Link", "Clicks", "Unique Visitors", "Conversions", "Revenue (USD)"],
      links.map((l) => {
        const cr = state.creators.find((c) => c.id === l.creatorId);
        return [
          cr?.name || "Creator",
          `@${cr?.handle || ""}`,
          l.shortUrl,
          l.clicks,
          l.uniqueVisitors,
          l.conversions,
          l.revenue,
        ];
      })
    );
    notify("Exported campaign report CSV.");
  };

  const payoutSummary =
    campaign.payoutModel === "per_deliverable"
      ? `${formatCurrency(campaign.payoutRate)} / approved post`
      : campaign.payoutModel === "per_click"
      ? `${formatCurrency(campaign.payoutRate, 2)} / unique click`
      : `${formatCurrency(campaign.payoutRate)} / conversion`;

  return (
    <div className="space-y-6">
      {/* Campaign Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#0A0A0A] transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All campaigns
          </button>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0A0A0A]">
            {campaign.title}
          </h2>
          <p className="mt-1 text-xs text-[#525252] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`font-medium capitalize ${
                campaign.status === "active"
                  ? "text-[#15803D]"
                  : campaign.status === "paused"
                  ? "text-[#B45309]"
                  : "text-[#737373]"
              }`}
            >
              {campaign.status}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{campaign.type} campaign</span>
            <span aria-hidden="true">·</span>
            <span>
              {campaign.visibility === "public"
                ? "Public on agaseke.me"
                : "Invite-only"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{payoutSummary}</span>
            <span aria-hidden="true">·</span>
            <span>
              {formatShortDate(campaign.startDate)} – {formatShortDate(campaign.endDate)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {campaign.status === "draft" && (
            <button
              type="button"
              onClick={() => updateCampaignStatus(campaign.id, "active")}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Publish live
            </button>
          )}
          {campaign.status === "active" && (
            <button
              type="button"
              onClick={() => updateCampaignStatus(campaign.id, "paused")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          )}
          {campaign.status === "paused" && (
            <button
              type="button"
              onClick={() => updateCampaignStatus(campaign.id, "active")}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#262626] transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Resume
            </button>
          )}
          {campaign.status !== "completed" && (
            <button
              type="button"
              onClick={() => updateCampaignStatus(campaign.id, "completed")}
              className="rounded-md border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#525252] hover:text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap"
            >
              Mark completed
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E5E5] rounded-lg bg-white divide-y lg:divide-y-0 divide-x divide-[#E5E5E5]">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Spent / Budget</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-medium text-[#0A0A0A] tabular-nums">
            {formatCurrency(campaign.spent)}
          </p>
          <p className="text-xs text-[#737373] font-mono tabular-nums mt-0.5">
            of {formatCurrency(campaign.budget)}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Submitted views</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-medium text-[#0A0A0A] tabular-nums">
            {formatNumber(totalViews)}
          </p>
          <p className="text-xs text-[#737373] mt-0.5 tabular-nums">
            {submissions.length} deliverables
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Unique link clicks</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-medium text-[#0A0A0A] tabular-nums">
            {formatExact(totalClicks)}
          </p>
          <p className="text-xs text-[#737373] mt-0.5 tabular-nums">
            {links.length} assigned links
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#737373]">Conversions</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-medium text-[#0A0A0A] tabular-nums">
            {formatExact(totalConversions)}
          </p>
          <p className="text-xs text-[#737373] font-mono tabular-nums mt-0.5">
            {formatCurrency(totalRevenue)} attributed
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-[#E5E5E5] overflow-x-auto">
        <div className="flex items-center gap-6 min-w-max">
          {(
            [
              { id: "submissions", label: `Submissions (${submissions.length})`, alert: pendingSubCount },
              { id: "links", label: `Tracking links (${links.length})`, alert: 0 },
              { id: "applications", label: `Applications (${applications.length})`, alert: pendingAppCount },
              { id: "analytics", label: "Analytics", alert: 0 },
              { id: "brief", label: "Brief", alert: 0 },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? "text-[#0A0A0A]" : "text-[#737373] hover:text-[#0A0A0A]"
                }`}
              >
                {tab.label}
                {tab.alert > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-[var(--brand-primary)]">
                    · {tab.alert} new
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--brand-primary)]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SUBMISSIONS */}
      {subTab === "submissions" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
              {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                    subStatusFilter === st
                      ? "bg-white text-[#0A0A0A] shadow-xs"
                      : "text-[#525252] hover:text-[#0A0A0A]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <p className="hidden sm:block text-xs text-[#737373]">
              Approving queues immediate payout to the creator&apos;s agaseke.me wallet.
            </p>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="rounded-lg border border-[#E5E5E5] bg-white py-14 px-6 text-center">
              <p className="text-sm font-medium text-[#0A0A0A]">No submissions in this view</p>
              <p className="mt-1 text-xs text-[#737373]">
                Verified creators submit live post URLs and metrics from agaseke.me.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSubmissions.map((sub) => {
                const creator = state.creators.find((c) => c.id === sub.creatorId);
                const ctr =
                  sub.metrics.views > 0
                    ? (sub.metrics.clicks / sub.metrics.views) * 100
                    : 0;
                const isRejecting = rejectingId === sub.id;

                return (
                  <article
                    key={sub.id}
                    className="rounded-lg border border-[#E5E5E5] bg-white p-5 flex flex-col lg:flex-row gap-5"
                  >
                    {/* Preview thumbnail or clean typographic link block */}
                    <div className="w-full lg:w-56 h-36 rounded-md overflow-hidden border border-[#E5E5E5] bg-[#FAFAFA] shrink-0">
                      {sub.thumbnail ? (
                        <ResilientImage
                          src={sub.thumbnail}
                          alt={sub.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full p-4 flex flex-col justify-between bg-[#FAFAFA]">
                          <Link2 className="w-4 h-4 text-[#737373]" />
                          <div>
                            <p className="text-xs font-medium text-[#0A0A0A]">
                              {sub.platform} link share
                            </p>
                            <p className="font-mono text-[11px] text-[#737373] truncate mt-0.5">
                              {sub.postUrl.replace(/^https?:\/\//, "")}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Content & metrics */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-semibold text-[#0A0A0A] truncate">
                              {sub.title}
                            </h3>
                            <p className="text-xs text-[#737373] mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span className="text-[#0A0A0A] font-medium">
                                {creator?.name || "Creator"}
                              </span>
                              <span className="font-mono">@{creator?.handle}</span>
                              <span aria-hidden="true">·</span>
                              <span>{sub.platform}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatRelativeTime(sub.submittedAt)}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-3 text-xs shrink-0">
                            <span
                              className={`font-medium capitalize ${
                                sub.status === "approved"
                                  ? "text-[#15803D]"
                                  : sub.status === "rejected"
                                  ? "text-[#B91C1C]"
                                  : "text-[#B45309]"
                              }`}
                            >
                              {sub.status}
                            </span>
                            <span aria-hidden="true" className="text-[#D4D4D4]">
                              |
                            </span>
                            <span className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                              {formatCurrency(sub.payoutAmount)}
                            </span>
                          </div>
                        </div>

                        <p className="mt-2.5 text-sm text-[#525252] line-clamp-2">{sub.caption}</p>

                        {sub.reviewNote && (
                          <p className="mt-2 text-xs text-[#737373]">
                            Review note: <span className="text-[#0A0A0A]">{sub.reviewNote}</span>
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#F0F0F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                          <div>
                            <span className="text-[#737373]">Views </span>
                            <span className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                              {formatNumber(sub.metrics.views)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#737373]">Likes </span>
                            <span className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                              {formatNumber(sub.metrics.likes)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#737373]">Clicks </span>
                            <span className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                              {formatNumber(sub.metrics.clicks)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#737373]">CTR </span>
                            <span className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                              {formatPercent(ctr)}
                            </span>
                          </div>
                          <a
                            href={sub.postUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#525252] hover:text-[#0A0A0A]"
                          >
                            Post URL
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>

                        {!isRejecting && (
                          <div className="flex items-center gap-2 shrink-0">
                            {sub.status !== "approved" && (
                              <button
                                type="button"
                                onClick={() => reviewSubmission(sub.id, "approved")}
                                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15803D] transition-colors whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </button>
                            )}
                            {sub.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingId(sub.id);
                                  setRejectReason("");
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#525252] hover:border-[#B91C1C] hover:text-[#B91C1C] transition-colors whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isRejecting && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Reason sent to creator on agaseke.me (optional)"
                            className="flex-1 h-9 rounded-md border border-[#E5E5E5] px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                reviewSubmission(sub.id, "rejected", rejectReason);
                                setRejectingId(null);
                              }}
                              className="h-9 rounded-md bg-[#B91C1C] px-3.5 text-xs font-medium text-white whitespace-nowrap"
                            >
                              Confirm reject
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingId(null)}
                              className="h-9 rounded-md border border-[#E5E5E5] px-3 text-xs font-medium text-[#525252]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: UNIQUE TRACKING LINKS */}
      {subTab === "links" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0A0A0A]">Destination URL</p>
              <p className="font-mono text-xs text-[#525252] truncate mt-0.5">
                {campaign.destinationUrl || `https://${state.account.domain || "brands.agaseke.me"}/${campaign.slug}`}
              </p>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <select
                value={selectedCreatorForLink}
                onChange={(e) => setSelectedCreatorForLink(e.target.value)}
                aria-label="Select creator for unique tracking link"
                className="h-9 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none min-w-[190px]"
              >
                <option value="">Assign unique link to creator...</option>
                {creatorsWithoutLink.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.name} (@{cr.handle})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedCreatorForLink}
                onClick={handleIssueLink}
                className="h-9 rounded-md bg-[var(--brand-primary)] px-3.5 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                Generate link
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
            {links.length === 0 ? (
              <div className="py-14 px-6 text-center">
                <p className="text-sm font-medium text-[#0A0A0A]">No tracking links issued yet</p>
                <p className="mt-1 text-xs text-[#737373]">
                  Select a creator above to mint their unique attribution link.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#737373]">
                      <th className="py-3 pl-5 pr-3 font-medium">Creator</th>
                      <th className="py-3 px-3 font-medium">Unique tracking URL</th>
                      <th className="py-3 px-3 font-medium text-right">Clicks</th>
                      <th className="py-3 px-3 font-medium text-right">Unique</th>
                      <th className="py-3 px-3 font-medium text-right">Conv.</th>
                      <th className="py-3 px-3 font-medium text-right">Rate</th>
                      <th className="py-3 px-3 font-medium text-right">Revenue</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0F0] text-sm">
                    {links.map((lnk) => {
                      const creator = state.creators.find((c) => c.id === lnk.creatorId);
                      const rate = lnk.clicks > 0 ? (lnk.conversions / lnk.clicks) * 100 : 0;
                      return (
                        <tr key={lnk.id} className="hover:bg-[#FAFAFA] transition-colors">
                          <td className="py-3.5 pl-5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <CreatorAvatar
                                name={creator?.name || "Creator"}
                                initials={creator?.initials || "CR"}
                                src={creator?.avatar}
                                size="sm"
                              />
                              <div>
                                <p className="text-sm font-medium text-[#0A0A0A]">
                                  {creator?.name}
                                </p>
                                <p className="font-mono text-[11px] text-[#737373]">
                                  @{creator?.handle}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono text-xs ${
                                  lnk.active ? "text-[#0A0A0A]" : "text-[#A3A3A3] line-through"
                                }`}
                              >
                                {lnk.shortUrl.replace("https://", "")}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(lnk.id, lnk.shortUrl)}
                                aria-label={`Copy ${lnk.shortUrl}`}
                                className="text-[#737373] hover:text-[#0A0A0A] p-1"
                              >
                                {copiedId === lnk.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#737373]">
                              {lnk.active ? "Active" : "Paused"} · last click{" "}
                              {formatRelativeTime(lnk.lastClickedAt)}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                            {formatExact(lnk.clicks)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#525252]">
                            {formatExact(lnk.uniqueVisitors)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                            {formatExact(lnk.conversions)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#525252]">
                            {formatPercent(rate)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                            {formatCurrency(lnk.revenue)}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!lnk.active}
                                onClick={() => simulateLinkClick(lnk.id)}
                                title="Record test click batch"
                                className="inline-flex items-center gap-1 rounded border border-[#E5E5E5] bg-white px-2 py-1 text-[11px] font-medium text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-40 whitespace-nowrap"
                              >
                                <MousePointerClick className="w-3 h-3" />
                                +12 clicks
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleTrackingLink(lnk.id)}
                                className="text-[11px] font-medium text-[#737373] hover:text-[#0A0A0A] whitespace-nowrap"
                              >
                                {lnk.active ? "Pause" : "Resume"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: APPLICATIONS FROM AGASEKE.ME */}
      {subTab === "applications" && (
        <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
          {applications.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-sm font-medium text-[#0A0A0A]">No creator applications</p>
              <p className="mt-1 text-xs text-[#737373]">
                {campaign.visibility === "public"
                  ? "Verified creators on agaseke.me can discover and apply to this campaign."
                  : "This campaign is invite-only. Invite creators from the Creators directory."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0F0F0]">
              {applications.map((app) => {
                const creator = state.creators.find((c) => c.id === app.creatorId);
                if (!creator) return null;
                return (
                  <li
                    key={app.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <CreatorAvatar
                        name={creator.name}
                        initials={creator.initials}
                        src={creator.avatar}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0A0A0A]">
                          {creator.name}{" "}
                          <span className="font-mono text-xs font-normal text-[#737373]">
                            @{creator.handle}
                          </span>
                        </p>
                        <p className="text-xs text-[#737373] mt-0.5 font-mono tabular-nums">
                          Verified · {creator.primaryPlatform} · {formatNumber(creator.followers)}{" "}
                          followers · {creator.engagementRate.toFixed(1)}% eng. ·{" "}
                          {formatRelativeTime(app.appliedAt)}
                        </p>
                        <p className="mt-2 text-sm text-[#525252] max-w-[68ch]">{app.pitch}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      {app.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => respondToApplication(app.id, "accepted")}
                            className="rounded-md bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#15803D] transition-colors whitespace-nowrap"
                          >
                            Accept &amp; issue link
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToApplication(app.id, "declined")}
                            className="rounded-md border border-[#E5E5E5] px-3 py-2 text-xs font-medium text-[#525252] hover:text-[#B91C1C] hover:border-[#B91C1C] transition-colors whitespace-nowrap"
                          >
                            Decline
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-medium capitalize ${
                            app.status === "accepted" ? "text-[#15803D]" : "text-[#737373]"
                          }`}
                        >
                          {app.status}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 4: ANALYTICS */}
      {subTab === "analytics" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-lg border border-[#E5E5E5] bg-white p-5">
            <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
              Clicks &amp; conversions over time
            </h3>
            <div className="mt-4 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={campaign.series} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cmpBrandFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={brandTheme.primary} stopOpacity={0.16} />
                      <stop offset="100%" stopColor={brandTheme.primary} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#F0F0F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#737373" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatNumber(Number(v))} tick={{ fontSize: 12, fill: "#737373" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0A0A0A",
                      border: "none",
                      borderRadius: "6px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      fontFamily: "IBM Plex Mono, monospace",
                    }}
                  />
                  <Area type="monotone" dataKey="clicks" stroke={brandTheme.primary} strokeWidth={2} fill="url(#cmpBrandFill)" />
                  <Area type="monotone" dataKey="conversions" stroke="#0A0A0A" strokeWidth={1.75} fill="none" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F0F0F0]">
              <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
                Top creator attribution
              </h3>
            </div>
            {links.length === 0 ? (
              <p className="p-6 text-xs text-[#737373]">No attributed link clicks yet.</p>
            ) : (
              <ul className="divide-y divide-[#F0F0F0]">
                {[...links]
                  .sort((a, b) => b.clicks - a.clicks)
                  .map((lnk, idx) => {
                    const creator = state.creators.find((c) => c.id === lnk.creatorId);
                    const share = totalClicks > 0 ? (lnk.clicks / totalClicks) * 100 : 0;
                    return (
                      <li key={lnk.id} className="px-5 py-3.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-[#0A0A0A]">
                            <span className="font-mono text-xs text-[#737373] mr-2">
                              0{idx + 1}.
                            </span>
                            {creator?.name}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#0A0A0A]">
                            {formatExact(lnk.clicks)} clicks
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 bg-[#F0F0F0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[var(--brand-primary)] rounded-full"
                            style={{ width: `${Math.max(2, share)}%` }}
                          />
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
                          {formatPercent(share)} share · {lnk.conversions} conversions ·{" "}
                          {formatCurrency(lnk.revenue)}
                        </p>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: BRIEF */}
      {subTab === "brief" && (
        <div className="rounded-lg border border-[#E5E5E5] bg-white p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h3 className="text-xs font-medium text-[#737373]">Creator brief</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0A0A0A] max-w-[65ch]">
                {campaign.brief}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-medium text-[#737373]">Required deliverables</h3>
              <ol className="mt-2.5 space-y-2 text-sm text-[#0A0A0A]">
                {campaign.deliverables.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs text-[#737373] mt-0.5">0{i + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
            {campaign.assetUrls && campaign.assetUrls.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-[#737373]">
                  Campaign assets (Cloudflare R2)
                </h3>
                <ul className="mt-2.5 space-y-1.5">
                  {campaign.assetUrls.map((url, idx) => (
                    <li key={`${url}_${idx}`}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-[#0A0A0A] hover:text-[var(--brand-primary)] break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        {url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <dl className="lg:col-span-5 space-y-3 text-sm border-t lg:border-t-0 lg:border-l border-[#F0F0F0] pt-5 lg:pt-0 lg:pl-8">
            <div className="flex justify-between gap-4">
              <dt className="text-[#737373]">Visibility</dt>
              <dd className="font-medium text-[#0A0A0A]">
                {campaign.visibility === "public" ? "Public on agaseke.me" : "Invite-only"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#737373]">Objective</dt>
              <dd className="font-medium text-[#0A0A0A]">{campaign.objective}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#737373]">Payout rule</dt>
              <dd className="font-mono text-xs font-medium text-[#0A0A0A] tabular-nums">
                {payoutSummary}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#737373]">Destination URL</dt>
              <dd className="font-mono text-xs text-[#0A0A0A] truncate max-w-[210px]">
                {campaign.destinationUrl}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#737373]">Shortlink base</dt>
              <dd className="font-mono text-xs text-[#0A0A0A]">agsk.me/r/{campaign.slug}/</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
