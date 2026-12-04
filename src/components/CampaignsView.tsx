import React, { useMemo, useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatCurrency, formatNumber, formatShortDate } from "../lib/format";
import type { CampaignStatus, CampaignType } from "../types";

interface CampaignsViewProps {
  onSelectCampaign: (campaignId: string) => void;
  onOpenCreate: () => void;
}

export function CampaignsView({ onSelectCampaign, onOpenCreate }: CampaignsViewProps) {
  const { state } = useApp();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | CampaignType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | CampaignStatus>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.campaigns.filter((c) => {
      if (typeFilter !== "all" && c.type !== typeFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q && !c.title.toLowerCase().includes(q) && !c.objective.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state.campaigns, query, typeFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:max-w-xs">
          <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search campaigns..."
            aria-label="Search campaigns"
            className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
            {(["all", "video", "photo", "link"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                  typeFilter === t
                    ? "bg-white text-[#0A0A0A] shadow-xs"
                    : "text-[#525252] hover:text-[#0A0A0A]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
            {(["all", "active", "draft", "paused", "completed"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? "bg-white text-[#0A0A0A] shadow-xs"
                    : "text-[#525252] hover:text-[#0A0A0A]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="font-display text-base font-semibold text-[#0A0A0A]">
              No matching campaigns
            </p>
            <p className="mt-1 text-xs text-[#737373]">
              Adjust your filters or publish a new brief to verified agaseke.me creators.
            </p>
            <button
              type="button"
              onClick={onOpenCreate}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-primary)] px-4 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New campaign
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#737373]">
                  <th className="py-3.5 pl-5 pr-4 font-medium">Campaign</th>
                  <th className="py-3.5 px-4 font-medium">Format / Access</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Creators</th>
                  <th className="py-3.5 px-4 font-medium text-right">Views</th>
                  <th className="py-3.5 px-4 font-medium text-right">Link clicks</th>
                  <th className="py-3.5 px-4 font-medium text-right">Budget spent</th>
                  <th className="py-3.5 pl-2 pr-5 font-medium text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0] text-sm">
                {filtered.map((cmp) => {
                  const subs = state.submissions.filter((s) => s.campaignId === cmp.id);
                  const pending = subs.filter((s) => s.status === "pending").length;
                  const apps = state.applications.filter(
                    (a) => a.campaignId === cmp.id && a.status === "pending"
                  ).length;
                  const views = subs.reduce((sum, s) => sum + s.metrics.views, 0);
                  const links = state.trackingLinks.filter((l) => l.campaignId === cmp.id);
                  const clicks = links.reduce((sum, l) => sum + l.clicks, 0);
                  const progress = cmp.budget > 0 ? Math.min(100, (cmp.spent / cmp.budget) * 100) : 0;

                  return (
                    <tr
                      key={cmp.id}
                      onClick={() => onSelectCampaign(cmp.id)}
                      className="hover:bg-[#FAFAFA] transition-colors cursor-pointer group"
                    >
                      <td className="py-4 pl-5 pr-4">
                        <p className="font-medium text-[#0A0A0A] group-hover:text-[var(--brand-primary)] transition-colors">
                          {cmp.title}
                        </p>
                        <p className="text-xs text-[#737373] mt-0.5">
                          Ends {formatShortDate(cmp.endDate)}
                          {pending > 0 && (
                            <>
                              {" "}
                              <span aria-hidden="true">·</span>{" "}
                              <span className="text-[var(--brand-primary)] font-medium">
                                {pending} pending review
                              </span>
                            </>
                          )}
                          {apps > 0 && (
                            <>
                              {" "}
                              <span aria-hidden="true">·</span>{" "}
                              <span className="text-[#0A0A0A]">{apps} applications</span>
                            </>
                          )}
                        </p>
                      </td>
                      <td className="py-4 px-4 text-xs text-[#525252] capitalize">
                        {cmp.type} <span aria-hidden="true">·</span>{" "}
                        {cmp.visibility === "public" ? "Public (agaseke.me)" : "Invite-only"}
                      </td>
                      <td className="py-4 px-4 text-xs font-medium capitalize">
                        <span
                          className={
                            cmp.status === "active"
                              ? "text-[#15803D]"
                              : cmp.status === "paused"
                              ? "text-[#B45309]"
                              : cmp.status === "completed"
                              ? "text-[#0A0A0A]"
                              : "text-[#737373]"
                          }
                        >
                          {cmp.status}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                        {cmp.enrolledCreatorIds.length}
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                        {formatNumber(views)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                        {formatNumber(clicks)}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="font-mono text-xs tabular-nums text-[#0A0A0A]">
                          {formatCurrency(cmp.spent)}{" "}
                          <span className="text-[#A3A3A3]">/ {formatCurrency(cmp.budget)}</span>
                        </p>
                        <div className="mt-1.5 h-1 w-24 ml-auto bg-[#F0F0F0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0A0A0A] rounded-full"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-4 pl-2 pr-5 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] group-hover:text-[#0A0A0A]">
                          Open
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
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
  );
}
