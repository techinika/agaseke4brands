import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useApp } from "../context/AppContext";
import { resolveBrandTheme } from "../lib/brandKit";
import { formatCurrency } from "../lib/format";
import type {
  AiOptimizationResult,
  AiStrategyPlan,
  Campaign,
  CampaignDraftPrefill,
  CampaignType,
} from "../types";

interface AiStudioViewProps {
  onCreateFromPlan: (prefill: CampaignDraftPrefill) => void;
}

export function AiStudioView({ onCreateFromPlan }: AiStudioViewProps) {
  const { state, logCustomActivity } = useApp();
  const brandTheme = resolveBrandTheme(state.account);
  const [mode, setMode] = useState<"planner" | "optimizer">("planner");

  // Planner form state
  const [product, setProduct] = useState(
    "Kinya Tap-to-Pay mobile wallet for cafes and weekend markets in Kigali"
  );
  const [objective, setObjective] = useState<Campaign["objective"]>("Conversions");
  const [budget, setBudget] = useState("5000");
  const [currency, setCurrency] = useState<"USD" | "RWF">("USD");
  const [audience, setAudience] = useState("Urban professionals and students aged 20–34");
  const [formats, setFormats] = useState<CampaignType[]>(["video", "link"]);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");
  const [plan, setPlan] = useState<AiStrategyPlan | null>(null);

  // Optimizer state
  const [scopeId, setScopeId] = useState<string>("all");
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState("");
  const [optimization, setOptimization] = useState<AiOptimizationResult | null>(null);

  const toggleFormat = (fmt: CampaignType) => {
    setFormats((prev) => {
      if (prev.includes(fmt)) {
        return prev.length > 1 ? prev.filter((x) => x !== fmt) : prev;
      }
      return [...prev, fmt];
    });
  };

  const runPlanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product.trim()) {
      setPlanError("Describe what you are promoting.");
      return;
    }
    setPlanLoading(true);
    setPlanError("");
    try {
      const res = await fetch("/api/ai/strategy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: state.account.companyName,
          product: product.trim(),
          objective,
          budget: Number(budget) || 5000,
          currency,
          audience: audience.trim(),
          formats,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanError(data?.error || "Failed to generate campaign plan.");
        return;
      }
      setPlan(data.plan as AiStrategyPlan);
      logCustomActivity(
        "ai",
        "Strategy plan generated",
        data.plan?.recommendedTitle || product.slice(0, 40),
        `Planned ${objective} campaign with ${currency} ${Number(budget).toLocaleString()} budget.`
      );
    } catch {
      setPlanError("Could not reach the server AI endpoint. Please retry.");
    } finally {
      setPlanLoading(false);
    }
  };

  const runOptimizer = async () => {
    setOptLoading(true);
    setOptError("");
    const targetCampaigns =
      scopeId === "all"
        ? state.campaigns
        : state.campaigns.filter((c) => c.id === scopeId);

    const payloadCampaigns = targetCampaigns.map((c) => {
      const subs = state.submissions.filter((s) => s.campaignId === c.id);
      const links = state.trackingLinks.filter((l) => l.campaignId === c.id);
      return {
        title: c.title,
        type: c.type,
        status: c.status,
        visibility: c.visibility,
        budgetUsd: c.budget,
        spentUsd: c.spent,
        views: subs.reduce((s, x) => s + x.metrics.views, 0),
        clicks: links.reduce((s, l) => s + l.clicks, 0),
        conversions: links.reduce((s, l) => s + l.conversions, 0),
        revenueUsd: links.reduce((s, l) => s + l.revenue, 0),
        pendingReviews: subs.filter((s) => s.status === "pending").length,
      };
    });

    const summary = {
      totalCampaigns: payloadCampaigns.length,
      totalSpentUsd: payloadCampaigns.reduce((s, c) => s + c.spentUsd, 0),
      totalBudgetUsd: payloadCampaigns.reduce((s, c) => s + c.budgetUsd, 0),
      totalViews: payloadCampaigns.reduce((s, c) => s + c.views, 0),
      totalClicks: payloadCampaigns.reduce((s, c) => s + c.clicks, 0),
      totalConversions: payloadCampaigns.reduce((s, c) => s + c.conversions, 0),
      totalRevenueUsd: payloadCampaigns.reduce((s, c) => s + c.revenueUsd, 0),
    };

    const scopeLabel =
      scopeId === "all"
        ? "All Brand Campaigns"
        : targetCampaigns[0]?.title || "Selected Campaign";

    try {
      const res = await fetch("/api/ai/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopeLabel,
          metricsSummary: summary,
          campaigns: payloadCampaigns,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOptError(data?.error || "Failed to analyze campaign performance.");
        return;
      }
      setOptimization(data.optimization as AiOptimizationResult);
      logCustomActivity(
        "ai",
        "Performance audit run",
        scopeLabel,
        `Analyzed ${summary.totalClicks.toLocaleString()} clicks and ${summary.totalConversions.toLocaleString()} conversions.`
      );
    } catch {
      setOptError("Could not reach the server AI endpoint. Please retry.");
    } finally {
      setOptLoading(false);
    }
  };

  const normalizeFormat = (val: string): CampaignType => {
    const lower = val.toLowerCase();
    if (lower.includes("photo")) return "photo";
    if (lower.includes("link")) return "link";
    return "video";
  };

  return (
    <div className="space-y-6">
      {/* Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E5E5] pb-4">
        <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1 w-fit">
          <button
            type="button"
            onClick={() => setMode("planner")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === "planner"
                ? "bg-white text-[#0A0A0A] shadow-xs"
                : "text-[#525252] hover:text-[#0A0A0A]"
            }`}
          >
            Campaign planner
          </button>
          <button
            type="button"
            onClick={() => setMode("optimizer")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === "optimizer"
                ? "bg-white text-[#0A0A0A] shadow-xs"
                : "text-[#525252] hover:text-[#0A0A0A]"
            }`}
          >
            Performance optimizer
          </button>
        </div>
        <p className="text-xs text-[#737373]">
          Plan future creator budgets or audit live attribution data.
        </p>
      </div>

      {mode === "planner" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={runPlanner}
            className="lg:col-span-5 rounded-lg border border-[#E5E5E5] bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
              Strategy inputs
            </h2>

            <div>
              <label htmlFor="ai-prod" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Product or launch focus
              </label>
              <textarea
                id="ai-prod"
                rows={3}
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className="w-full rounded-md border border-[#E5E5E5] p-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ai-obj" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                  Objective
                </label>
                <select
                  id="ai-obj"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value as Campaign["objective"])}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm focus:border-[#0A0A0A] focus:outline-none"
                >
                  <option value="Awareness">Awareness</option>
                  <option value="Traffic">Traffic</option>
                  <option value="Conversions">Conversions</option>
                  <option value="Product Launch">Product Launch</option>
                </select>
              </div>
              <div>
                <label htmlFor="ai-budget" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                  Budget
                </label>
                <div className="flex">
                  <input
                    id="ai-budget"
                    type="number"
                    min={100}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full h-10 rounded-l-md border border-r-0 border-[#E5E5E5] px-3 font-mono text-sm tabular-nums focus:border-[#0A0A0A] focus:outline-none"
                  />
                  <select
                    aria-label="Currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as "USD" | "RWF")}
                    className="h-10 rounded-r-md border border-[#E5E5E5] bg-[#FAFAFA] px-2 font-mono text-xs"
                  >
                    <option value="USD">USD</option>
                    <option value="RWF">RWF</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="ai-aud" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Target audience
              </label>
              <input
                id="ai-aud"
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                Allowed formats
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(["video", "photo", "link"] as const).map((fmt) => {
                  const selected = formats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => toggleFormat(fmt)}
                      className={`h-9 rounded-md border text-xs font-medium capitalize transition-colors ${
                        selected
                          ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                          : "border-[#E5E5E5] bg-white text-[#525252] hover:border-[#0A0A0A]"
                      }`}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>

            {planError && (
              <p className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]" role="alert">
                {planError}
              </p>
            )}

            <button
              type="submit"
              disabled={planLoading}
              className="w-full h-11 rounded-md bg-[var(--brand-primary)] text-sm font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors"
            >
              {planLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building plan...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate campaign plan
                </>
              )}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-lg border border-[#E5E5E5] bg-white p-6 min-h-[420px]">
            {planLoading ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-6 w-2/3 bg-[#F0F0F0] rounded" />
                <div className="h-4 w-full bg-[#F5F5F5] rounded" />
                <div className="h-4 w-5/6 bg-[#F5F5F5] rounded" />
                <div className="grid grid-cols-4 gap-3 pt-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-16 bg-[#F5F5F5] rounded" />
                  ))}
                </div>
                <div className="h-44 bg-[#F5F5F5] rounded mt-4" />
              </div>
            ) : !plan ? (
              <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6">
                <p className="font-display text-lg font-semibold text-[#0A0A0A]">
                  Ready to model your next campaign
                </p>
                <p className="mt-1.5 text-xs text-[#737373] max-w-sm">
                  Set your budget, objective, and format mix to receive a creator allocation plan,
                  projected KPIs, and a draft brief you can publish in one click.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#F0F0F0]">
                  <div>
                    <p className="font-mono text-xs text-[#737373] capitalize">
                      Recommended · {plan.primaryFormat} primary
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                      {plan.recommendedTitle}
                    </h3>
                    <p className="mt-2 text-sm text-[#525252]">{plan.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateFromPlan({
                        title: plan.recommendedTitle,
                        type: normalizeFormat(plan.primaryFormat),
                        budget: currency === "USD" ? Number(budget) || 5000 : Math.round((Number(budget) || 5000000) / 1350),
                        objective,
                        brief: plan.suggestedBrief,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-fg)] transition-colors whitespace-nowrap shrink-0"
                  >
                    Turn into campaign
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Projected metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#E5E5E5] rounded-md divide-y sm:divide-y-0 divide-x divide-[#E5E5E5]">
                  <div className="p-3">
                    <p className="text-[11px] text-[#737373]">Est. views</p>
                    <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums mt-0.5">
                      {plan.projectedMetrics.estimatedViews}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-[#737373]">Est. clicks</p>
                    <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums mt-0.5">
                      {plan.projectedMetrics.estimatedClicks}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-[#737373]">Conversions</p>
                    <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums mt-0.5">
                      {plan.projectedMetrics.estimatedConversions}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-[#737373]">Target CPA</p>
                    <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums mt-0.5">
                      {plan.projectedMetrics.targetCpa}
                    </p>
                  </div>
                </div>

                {/* Budget Split Bar Chart */}
                <div>
                  <h4 className="text-xs font-medium text-[#737373] mb-3">Budget split (%)</h4>
                  <div className="h-[160px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={plan.budgetSplit}
                        layout="vertical"
                        margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                      >
                        <CartesianGrid stroke="#F0F0F0" horizontal={false} />
                        <XAxis
                          type="number"
                          domain={[0, 100]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fontSize: 11, fill: "#737373" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="channel"
                          width={120}
                          tick={{ fontSize: 11, fill: "#0A0A0A" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val: unknown) => [`${val}%`, "Share"]}
                          contentStyle={{
                            backgroundColor: "#0A0A0A",
                            border: "none",
                            borderRadius: "6px",
                            color: "#FFFFFF",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="percentage" fill={brandTheme.primary} radius={[0, 4, 4, 0]} barSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Creator mix */}
                <div>
                  <h4 className="text-xs font-medium text-[#737373] mb-2">Creator tier mix</h4>
                  <table className="w-full text-left border-collapse text-xs border-y border-[#E5E5E5]">
                    <thead>
                      <tr className="border-b border-[#F0F0F0] text-[#737373]">
                        <th className="py-2 font-medium">Tier</th>
                        <th className="py-2 font-medium text-right">Count</th>
                        <th className="py-2 font-medium text-right">Payout / creator</th>
                        <th className="py-2 pl-4 font-medium">Focus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F0]">
                      {plan.creatorMix.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 font-medium text-[#0A0A0A]">{row.tier}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{row.count}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {currency === "USD"
                              ? formatCurrency(row.payoutPerCreator)
                              : `${row.payoutPerCreator.toLocaleString()} RWF`}
                          </td>
                          <td className="py-2.5 pl-4 text-[#525252]">{row.focus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Creative angles */}
                <div>
                  <h4 className="text-xs font-medium text-[#737373] mb-2">Creative hooks</h4>
                  <ol className="divide-y divide-[#F0F0F0] border-t border-[#F0F0F0] text-sm">
                    {plan.contentAngles.map((angle, i) => (
                      <li key={i} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-[#0A0A0A]">
                          <span className="font-mono text-xs text-[#737373] mr-2">0{i + 1}.</span>
                          {angle.hook}
                        </span>
                        <span className="text-xs text-[#737373] shrink-0">
                          {angle.format} · {angle.cta}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === "optimizer" && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#E5E5E5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <label htmlFor="opt-scope" className="text-xs font-medium text-[#0A0A0A] whitespace-nowrap">
                Audit scope
              </label>
              <select
                id="opt-scope"
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                className="h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] max-w-md w-full focus:border-[#0A0A0A] focus:outline-none"
              >
                <option value="all">All workspace campaigns ({state.campaigns.length})</option>
                {state.campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.type} · {c.status})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={optLoading}
              onClick={runOptimizer}
              className="h-10 rounded-md bg-[var(--brand-primary)] px-4 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {optLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing metrics...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Analyze performance
                </>
              )}
            </button>
          </div>

          {optError && (
            <p
              className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
              role="alert"
            >
              {optError}
            </p>
          )}

          {optimization ? (
            <div className="rounded-lg border border-[#E5E5E5] bg-white p-6 space-y-6">
              <div>
                <p className="text-xs text-[#737373]">Executive takeaway</p>
                <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  {optimization.headline}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#F0F0F0]">
                <div>
                  <p className="text-xs font-medium text-[#15803D]">Winning signal</p>
                  <p className="mt-1 text-sm text-[#0A0A0A]">{optimization.topSignal}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#B45309]">Watchout</p>
                  <p className="mt-1 text-sm text-[#0A0A0A]">{optimization.watchout}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#F0F0F0]">
                <h4 className="text-xs font-medium text-[#737373] mb-3">Prioritized actions</h4>
                <div className="divide-y divide-[#F0F0F0] border-y border-[#E5E5E5]">
                  {optimization.actions.map((item, idx) => (
                    <div
                      key={idx}
                      className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#0A0A0A]">
                          <span
                            className={`mr-2 text-xs font-mono ${
                              item.priority.toLowerCase() === "high"
                                ? "text-[var(--brand-primary)]"
                                : "text-[#737373]"
                            }`}
                          >
                            {item.priority}
                          </span>
                          {item.action}
                        </p>
                        <p className="mt-1 text-xs text-[#525252]">{item.rationale}</p>
                      </div>
                      <span className="font-mono text-xs font-medium text-[#0A0A0A] shrink-0 tabular-nums">
                        {item.expectedImpact}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : !optLoading ? (
            <div className="rounded-lg border border-[#E5E5E5] bg-white py-16 px-6 text-center">
              <p className="font-display text-base font-semibold text-[#0A0A0A]">
                Audit live spend &amp; link attribution
              </p>
              <p className="mt-1 text-xs text-[#737373] max-w-sm mx-auto">
                Sends your current campaign views, unique link clicks, conversions, and spend ratios
                to identify where to reallocate budget.
              </p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
