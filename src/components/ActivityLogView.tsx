import React, { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { useApp } from "../context/AppContext";
import { downloadCsv, formatDateTime, formatRelativeTime } from "../lib/format";
import type { ActivityCategory } from "../types";

const CATEGORIES: Array<{ id: "all" | ActivityCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "campaigns", label: "Campaigns" },
  { id: "submissions", label: "Submissions" },
  { id: "links", label: "Links" },
  { id: "creators", label: "Creators" },
  { id: "ai", label: "AI Studio" },
  { id: "billing", label: "Billing" },
  { id: "account", label: "Account" },
];

export function ActivityLogView() {
  const { state, notify } = useApp();
  const [category, setCategory] = useState<"all" | ActivityCategory>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.activityLog.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (
        q &&
        !item.action.toLowerCase().includes(q) &&
        !item.target.toLowerCase().includes(q) &&
        !item.detail.toLowerCase().includes(q) &&
        !item.actor.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.activityLog, category, query]);

  const handleExport = () => {
    downloadCsv(
      `${state.account.username || "brand"}-activity-log.csv`,
      ["Timestamp", "Actor", "Role", "Category", "Action", "Target", "Detail", "IP"],
      filtered.map((e) => [
        e.timestamp,
        e.actor,
        e.actorRole,
        e.category,
        e.action,
        e.target,
        e.detail,
        e.ipAddress,
      ])
    );
    notify("Exported activity log CSV.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:max-w-xs">
          <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, action, target..."
            aria-label="Search activity log"
            className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap self-start lg:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export audit CSV
        </button>
      </div>

      {/* Category filter strip */}
      <div className="overflow-x-auto">
        <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1 min-w-max">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                category === c.id
                  ? "bg-white text-[#0A0A0A] shadow-xs"
                  : "text-[#525252] hover:text-[#0A0A0A]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Audit Ledger */}
      <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-[#0A0A0A]">No activity recorded</p>
            <p className="mt-1 text-xs text-[#737373]">
              Try clearing your filter or search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#737373]">
                  <th className="py-3 pl-5 pr-3 font-medium">Time</th>
                  <th className="py-3 px-3 font-medium">Actor</th>
                  <th className="py-3 px-3 font-medium">Area</th>
                  <th className="py-3 px-3 font-medium">Action &amp; detail</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">IP / Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {filtered.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#FAFAFA] transition-colors">
                    <td className="py-3.5 pl-5 pr-3 align-top whitespace-nowrap">
                      <p className="font-mono text-xs text-[#0A0A0A] tabular-nums">
                        {formatRelativeTime(evt.timestamp)}
                      </p>
                      <p className="font-mono text-[11px] text-[#737373] tabular-nums">
                        {formatDateTime(evt.timestamp)}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      <p className="text-xs font-medium text-[#0A0A0A]">{evt.actor}</p>
                      <p className="text-[11px] text-[#737373]">{evt.actorRole}</p>
                    </td>
                    <td className="py-3.5 px-3 align-top text-xs text-[#525252] capitalize whitespace-nowrap">
                      {evt.category === "ai" ? "AI Studio" : evt.category}
                    </td>
                    <td className="py-3.5 px-3 align-top">
                      <p className="text-sm text-[#0A0A0A]">
                        <span className="font-medium">{evt.action}</span>
                        <span className="text-[#737373]" aria-hidden="true">
                          {" "}
                          ·{" "}
                        </span>
                        <span className="font-mono text-xs text-[#0A0A0A]">{evt.target}</span>
                      </p>
                      <p className="text-xs text-[#525252] mt-0.5">{evt.detail}</p>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 align-top text-right font-mono text-[11px] text-[#737373] tabular-nums whitespace-nowrap">
                      {evt.ipAddress}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
