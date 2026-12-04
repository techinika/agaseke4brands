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
import { ArrowUpRight, Check, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  formatCurrency,
  formatNumber,
  formatRelativeTime,
} from "../lib/format";
import { resolveBrandTheme } from "../lib/brandKit";
import { CreatorAvatar } from "./BrandMark";
import type { CampaignType, WorkspaceTab } from "../types";

interface OverviewViewProps {
  onSelectCampaign: (campaignId: string, subTab?: "submissions" | "links" | "applications") => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenCreateCampaign: () => void;
}

const FORMAT_LABELS: Record<CampaignType, string> = {
  video: "Video",
  photo: "Photo",
  link: "Link",
};

export function OverviewView({
  onSelectCampaign,
  onNavigate,
  onOpenCreateCampaign,
}: OverviewViewProps) {
  const { state, reviewSubmission } = useApp();
  const brandTheme = resolveBrandTheme(state.account);
  const [metric, setMetric] = useState<"views" | "clicks" | "conversions">("views");
  const [formatFilter, setFormatFilter] = useState<"all" | CampaignType>("all");

  const totals = useMemo(() => {
    const activeCampaigns = state.campaigns.filter((c) => c.status === "active");
    const totalSpent = state.campaigns.reduce((sum, c) => sum + c.spent, 0);
    const totalBudget = state.campaigns.reduce((sum, c) => sum + c.budget, 0);
    const totalViews = state.submissions.reduce((sum, s) => sum + s.metrics.views, 0);
    const totalClicks = state.trackingLinks.reduce((sum, l) => sum + l.clicks, 0);
    const totalConversions = state.trackingLinks.reduce((sum, l) => sum + l.conversions, 0);
    const pendingSubs = state.submissions.filter((s) => s.status === "pending");
    const pendingApps = state.applications.filter((a) => a.status === "pending");
    return {
      activeCount: activeCampaigns.length,
      totalSpent,
      totalBudget,
      totalViews,
      totalClicks,
      totalConversions,
      pendingSubs,
      pendingAppsCount: pendingApps.length,
    };
  }, [state.campaigns, state.submissions, state.trackingLinks, state.applications]);

  const aggregateSeries = useMemo(() => {
    const filtered =
      formatFilter === "all"
        ? state.campaigns
        : state.campaigns.filter((c) => c.type === formatFilter);
    const dates = ["Nov 14", "Nov 18", "Nov 22", "Nov 26", "Nov 30", "Dec 04"];
    return dates.map((date, idx) => {
      let views = 0;
      let clicks = 0;
      let conversions = 0;
      for (const c of filtered) {
        const pt = c.series[idx];
        if (pt) {
          views += pt.views;
          clicks += pt.clicks;
          conversions += pt.conversions;
        }
      }
      return { date, views, clicks, conversions };
    });
  }, [state.campaigns, formatFilter]);

  const activeCampaigns = useMemo(
    () => state.campaigns.filter((c) => c.status === "active" || c.status === "draft").slice(0, 5),
    [state.campaigns]
  );

  return (
    <div className="space-y-8">
      {/* KPI Strip — flat hairline divided cells, zero nested cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E5E5] rounded-lg bg-white divide-y lg:divide-y-0 divide-x divide-[#E5E5E5]">
        <button
          type="button"
          onClick={() => onNavigate("billing")}
          className="p-5 text-left hover:bg-[#FAFAFA] transition-colors rounded-tl-lg"
        >
          <p className="text-xs text-[#737373]">Total spend</p>
          <p className="mt-2 font-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#0A0A0A] tabular-nums">
            {formatCurrency(totals.totalSpent)}
          </p>
          <p className="mt-1 text-xs text-[#525252] font-mono tabular-nums">
            of {formatCurrency(totals.totalBudget)} allocated
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("campaigns")}
          className="p-5 text-left hover:bg-[#FAFAFA] transition-colors"
        >
          <p className="text-xs text-[#737373]">Verified views</p>
          <p className="mt-2 font-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#0A0A0A] tabular-nums">
            {formatNumber(totals.totalViews)}
          </p>
          <p className="mt-1 text-xs text-[#525252] tabular-nums">
            {totals.activeCount} active campaigns
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            const linkCmp = state.campaigns.find((c) => c.type === "link") || state.campaigns[0];
            if (linkCmp) onSelectCampaign(linkCmp.id, "links");
          }}
          className="p-5 text-left hover:bg-[#FAFAFA] transition-colors"
        >
          <p className="text-xs text-[#737373]">Tracked link clicks</p>
          <p className="mt-2 font-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#0A0A0A] tabular-nums">
            {formatNumber(totals.totalClicks)}
          </p>
          <p className="mt-1 text-xs text-[#525252] font-mono tabular-nums">
            {formatNumber(totals.totalConversions)} conversions
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            const firstPending = totals.pendingSubs[0];
            if (firstPending) onSelectCampaign(firstPending.campaignId, "submissions");
            else onNavigate("campaigns");
          }}
          className="p-5 text-left hover:bg-[#FAFAFA] transition-colors rounded-br-lg"
        >
          <p className="text-xs text-[#737373]">Pending reviews</p>
          <p
            className={`mt-2 font-mono text-2xl sm:text-[28px] font-medium tracking-tight tabular-nums ${
              totals.pendingSubs.length > 0 ? "text-[var(--brand-primary)]" : "text-[#0A0A0A]"
            }`}
          >
            {totals.pendingSubs.length}
          </p>
          <p className="mt-1 text-xs text-[#525252] tabular-nums">
            {totals.pendingAppsCount} creator applications
          </p>
        </button>
      </div>

      {/* Real-time Performance Chart */}
      <section className="rounded-lg border border-[#E5E5E5] bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#F0F0F0]">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#0A0A0A]">
              Performance trend
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Cumulative reach and unique link attribution across campaigns
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
              {(["all", "video", "photo", "link"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormatFilter(fmt)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                    formatFilter === fmt
                      ? "bg-white text-[#0A0A0A] shadow-xs"
                      : "text-[#525252] hover:text-[#0A0A0A]"
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
              {(["views", "clicks", "conversions"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                    metric === m
                      ? "bg-[#0A0A0A] text-white"
                      : "text-[#525252] hover:text-[#0A0A0A]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={aggregateSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="overviewBrandGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={brandTheme.primary} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={brandTheme.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#F0F0F0" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12, fill: "#737373" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatNumber(Number(v))}
                tick={{ fontSize: 12, fill: "#737373" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0A0A0A",
                  border: "none",
                  borderRadius: "6px",
                  color: "#FFFFFF",
                  fontSize: "12px",
                  fontFamily: "IBM Plex Mono, monospace",
                }}
                formatter={(val: unknown) => [formatNumber(Number(val)), metric]}
              />
              <Area
                type="monotone"
                dataKey={metric}
                stroke={brandTheme.primary}
                strokeWidth={2}
                fill="url(#overviewBrandGradient)"
                activeDot={{ r: 4, fill: brandTheme.primary, stroke: "#FFFFFF", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bottom 2-column grid: Campaigns Table + Quick Review Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Campaigns Table */}
        <section className="xl:col-span-7 rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0F0F0]">
            <h2 className="font-display text-base font-semibold tracking-tight text-[#0A0A0A]">
              Campaigns
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("campaigns")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[var(--brand-primary)] transition-colors whitespace-nowrap"
            >
              View all
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeCampaigns.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#525252]">No active campaigns yet.</p>
              <button
                type="button"
                onClick={onOpenCreateCampaign}
                className="mt-3 rounded-md bg-[var(--brand-primary)] px-4 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors"
              >
                Create first campaign
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F0F0F0] text-xs text-[#737373]">
                    <th className="py-3 pl-5 pr-3 font-medium">Campaign</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 font-medium text-right">Clicks</th>
                    <th className="py-3 pl-3 pr-5 font-medium text-right">Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0] text-sm">
                  {activeCampaigns.map((cmp) => {
                    const clicks = state.trackingLinks
                      .filter((l) => l.campaignId === cmp.id)
                      .reduce((s, l) => s + l.clicks, 0);
                    const pendingCount = state.submissions.filter(
                      (s) => s.campaignId === cmp.id && s.status === "pending"
                    ).length;

                    return (
                      <tr
                        key={cmp.id}
                        onClick={() => onSelectCampaign(cmp.id)}
                        className="hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <p className="font-medium text-[#0A0A0A] leading-snug">{cmp.title}</p>
                          <p className="text-xs text-[#737373] mt-0.5">
                            {FORMAT_LABELS[cmp.type]} <span aria-hidden="true">·</span>{" "}
                            {cmp.visibility === "public" ? "Public" : "Invite-only"}
                            {pendingCount > 0 && (
                              <>
                                {" "}
                                <span aria-hidden="true">·</span>{" "}
                                <span className="text-[var(--brand-primary)] font-medium">
                                  {pendingCount} to review
                                </span>
                              </>
                            )}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-xs capitalize">
                          <span
                            className={
                              cmp.status === "active"
                                ? "text-[#15803D] font-medium"
                                : cmp.status === "draft"
                                ? "text-[#737373]"
                                : "text-[#525252]"
                            }
                          >
                            {cmp.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                          {formatNumber(clicks)}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                          {formatCurrency(cmp.spent)}
                          <span className="text-[#A3A3A3]"> / {formatCurrency(cmp.budget)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Quick Submission Approval Queue */}
        <section className="xl:col-span-5 rounded-lg border border-[#E5E5E5] bg-white overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0F0F0]">
            <h2 className="font-display text-base font-semibold tracking-tight text-[#0A0A0A]">
              Awaiting review
            </h2>
            <span className="font-mono text-xs text-[#737373] tabular-nums">
              {totals.pendingSubs.length} open
            </span>
          </div>

          {totals.pendingSubs.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <p className="text-sm font-medium text-[#0A0A0A]">All caught up</p>
              <p className="mt-1 text-xs text-[#737373]">
                New creator submissions from agaseke.me appear here in real time.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0F0F0]">
              {totals.pendingSubs.slice(0, 4).map((sub) => {
                const creator = state.creators.find((c) => c.id === sub.creatorId);
                return (
                  <li key={sub.id} className="px-5 py-4 hover:bg-[#FAFAFA] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectCampaign(sub.campaignId, "submissions")}
                        className="flex items-start gap-3 text-left min-w-0"
                      >
                        <CreatorAvatar
                          name={creator?.name || "Creator"}
                          initials={creator?.initials || "CR"}
                          src={creator?.avatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0A0A0A] truncate">{sub.title}</p>
                          <p className="text-xs text-[#737373] mt-0.5 truncate">
                            @{creator?.handle} <span aria-hidden="true">·</span> {sub.platform}{" "}
                            <span aria-hidden="true">·</span> {formatRelativeTime(sub.submittedAt)}
                          </p>
                          <p className="font-mono text-xs text-[#525252] mt-1 tabular-nums">
                            {formatNumber(sub.metrics.views)} views ·{" "}
                            {formatNumber(sub.metrics.clicks)} clicks ·{" "}
                            {formatCurrency(sub.payoutAmount)}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => reviewSubmission(sub.id, "approved")}
                          title="Approve submission"
                          aria-label={`Approve ${sub.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#E5E5E5] bg-white text-[#15803D] hover:border-[#15803D] hover:bg-[#F0FDF4] transition-colors"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewSubmission(sub.id, "rejected", "Returned from quick review.")
                          }
                          title="Reject submission"
                          aria-label={`Reject ${sub.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#E5E5E5] bg-white text-[#B91C1C] hover:border-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
