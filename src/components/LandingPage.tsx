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
import { ArrowRight, ArrowUpRight, Check, Copy, Menu, X } from "lucide-react";
import { AgasekeIcon, CreatorAvatar, ResilientImage } from "./BrandMark";
import { ASSETS, PLANS } from "../lib/seed";
import { formatCurrency, formatNumber } from "../lib/format";
import { useApp } from "../context/AppContext";
import type { BillingCycle, PlanId } from "../types";

interface LandingPageProps {
  onOpenAuth: (mode: "signup" | "signin", planId?: PlanId) => void;
  onEnterWorkspace: (targetTab?: "overview" | "ai" | "creators") => void;
}

const PREVIEW_SERIES: Record<
  "7D" | "30D" | "90D",
  Array<{ label: string; views: number; clicks: number; conversions: number }>
> = {
  "7D": [
    { label: "Nov 28", views: 44200, clicks: 1840, conversions: 142 },
    { label: "Nov 29", views: 51800, clicks: 2190, conversions: 169 },
    { label: "Nov 30", views: 48600, clicks: 2050, conversions: 158 },
    { label: "Dec 01", views: 63400, clicks: 2810, conversions: 224 },
    { label: "Dec 02", views: 71900, clicks: 3290, conversions: 264 },
    { label: "Dec 03", views: 69100, clicks: 3140, conversions: 249 },
    { label: "Dec 04", views: 82400, clicks: 3820, conversions: 308 },
  ],
  "30D": [
    { label: "Nov 05", views: 112000, clicks: 4120, conversions: 312 },
    { label: "Nov 10", views: 148000, clicks: 5640, conversions: 438 },
    { label: "Nov 15", views: 189000, clicks: 7210, conversions: 562 },
    { label: "Nov 20", views: 226000, clicks: 9040, conversions: 715 },
    { label: "Nov 25", views: 284000, clicks: 11680, conversions: 928 },
    { label: "Nov 30", views: 342000, clicks: 14120, conversions: 1140 },
    { label: "Dec 04", views: 418000, clicks: 17490, conversions: 1426 },
  ],
  "90D": [
    { label: "Sep", views: 620000, clicks: 24800, conversions: 1920 },
    { label: "Mid Sep", views: 780000, clicks: 31200, conversions: 2460 },
    { label: "Oct", views: 940000, clicks: 39400, conversions: 3180 },
    { label: "Mid Oct", views: 1120000, clicks: 46900, conversions: 3790 },
    { label: "Nov", views: 1340000, clicks: 56200, conversions: 4510 },
    { label: "Dec", views: 1580000, clicks: 67800, conversions: 5490 },
  ],
};

export function LandingPage({ onOpenAuth, onEnterWorkspace }: LandingPageProps) {
  const { state } = useApp();
  const [range, setRange] = useState<"7D" | "30D" | "90D">("30D");
  const [metric, setMetric] = useState<"views" | "clicks" | "conversions">("clicks");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [copiedDemo, setCopiedDemo] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const chartData = PREVIEW_SERIES[range];
  const latestPoint = chartData[chartData.length - 1];
  const featuredCreators = useMemo(
    () => state.creators.filter((c) => c.verified).slice(0, 4),
    [state.creators]
  );

  const handleCopyDemoLink = () => {
    navigator.clipboard?.writeText("https://agsk.me/r/tap-kigali/pat9f2").catch(() => {});
    setCopiedDemo(true);
    window.setTimeout(() => setCopiedDemo(false), 1800);
  };

  return (
    <div className="min-h-screen bg-white text-[#0A0A0A]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E5E5E5] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-8 px-5 sm:px-8">
          {/* Zone 1: Brand wordmark only */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-[#0A0A0A] whitespace-nowrap shrink-0"
          >
            <AgasekeIcon className="w-6 h-6 shrink-0" />
            <span className="font-display text-[17px] font-semibold tracking-tight whitespace-nowrap shrink-0">
              Agaseke for Brands
            </span>
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525252]"
          >
            <a
              href="#analytics"
              className="hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#capabilities"
              className="hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0"
            >
              Campaigns
            </a>
            <a
              href="#creators"
              className="hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0"
            >
              Creators
            </a>
            <a
              href="#pricing"
              className="hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          {/* Zone 3: Single primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="hidden sm:inline-flex items-center justify-center rounded-md bg-[#FF0000] px-4 py-2 text-sm font-medium text-white hover:bg-[#D90000] transition-colors whitespace-nowrap shrink-0"
            >
              Start free
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden inline-flex items-center justify-center p-2 text-[#0A0A0A] rounded-md hover:bg-[#F5F5F5]"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-[#E5E5E5] bg-white px-5 py-4 space-y-3">
            <div className="flex flex-col gap-2.5 text-sm font-medium text-[#0A0A0A]">
              <a href="#analytics" onClick={() => setMobileNavOpen(false)} className="py-1.5">
                Analytics
              </a>
              <a href="#capabilities" onClick={() => setMobileNavOpen(false)} className="py-1.5">
                Campaigns
              </a>
              <a href="#creators" onClick={() => setMobileNavOpen(false)} className="py-1.5">
                Creators
              </a>
              <a href="#pricing" onClick={() => setMobileNavOpen(false)} className="py-1.5">
                Pricing
              </a>
            </div>
            <div className="pt-2 border-t border-[#F0F0F0] flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenAuth("signup");
                }}
                className="w-full py-2.5 rounded-md bg-[#FF0000] text-sm font-medium text-white"
              >
                Start free
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onEnterWorkspace("overview");
                }}
                className="w-full py-2.5 rounded-md border border-[#E5E5E5] text-sm font-medium text-[#0A0A0A]"
              >
                Open live demo
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero: Balanced 2-Column Split + Full-Width Proof Strip Below */}
        <section className="mx-auto max-w-[1240px] px-5 sm:px-8 pt-12 sm:pt-16 pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-1">
              <div>
                <p className="text-xs font-medium text-[#737373] font-mono tabular-nums">
                  brands.agaseke.me <span aria-hidden="true">·</span> For companies &amp; agencies
                </p>
                <h1 className="mt-4 font-display font-semibold tracking-[-0.03em] leading-[1.05] text-[#0A0A0A] text-balance text-[clamp(2.3rem,4.1vw,3.6rem)]">
                  Run campaigns with verified creators.
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#525252] max-w-[44ch]">
                  Publish video, photo, or trackable link campaigns straight to verified{" "}
                  <span className="text-[#0A0A0A] font-medium">agaseke.me</span> creators. Review
                  submissions, count every click, and plan budgets with AI.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenAuth("signup")}
                    className="inline-flex items-center gap-2 rounded-md bg-[#FF0000] px-5 py-3 text-sm font-medium text-white hover:bg-[#D90000] transition-colors whitespace-nowrap shrink-0"
                  >
                    Create brand account
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace("overview")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-5 py-3 text-sm font-medium text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors whitespace-nowrap shrink-0"
                  >
                    Open live demo
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-5 border-t border-[#F0F0F0] flex items-center justify-between gap-4 text-xs text-[#737373]">
                <span>Brand-only portal. Creators stay on agaseke.me.</span>
                <button
                  type="button"
                  onClick={() => onOpenAuth("signin")}
                  className="font-medium text-[#0A0A0A] hover:text-[#FF0000] transition-colors whitespace-nowrap shrink-0"
                >
                  Sign in
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative h-full min-h-[280px] sm:min-h-[380px] lg:min-h-[440px] overflow-hidden rounded-lg border border-[#E5E5E5] bg-[#FAFAFA]">
                <ResilientImage
                  src={ASSETS.heroStudio}
                  alt="Creative team reviewing influencer video campaign performance in a sunlit studio"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column quantified proof strip */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-y border-[#E5E5E5] divide-y lg:divide-y-0 divide-x divide-[#E5E5E5]">
            <div className="py-6 pr-6">
              <p className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-[#0A0A0A] tabular-nums">
                2,840+
              </p>
              <p className="mt-1 text-xs text-[#525252]">Verified creators on agaseke.me</p>
            </div>
            <div className="py-6 px-6">
              <p className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-[#0A0A0A] tabular-nums">
                48.2M
              </p>
              <p className="mt-1 text-xs text-[#525252]">Monthly verified campaign views</p>
            </div>
            <div className="py-6 pr-6 lg:px-6">
              <p className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-[#0A0A0A] tabular-nums">
                3.9×
              </p>
              <p className="mt-1 text-xs text-[#525252]">Avg. return on link campaigns (Q4)</p>
            </div>
            <div className="py-6 pl-6">
              <p className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-[#0A0A0A] tabular-nums">
                &lt; 4 min
              </p>
              <p className="mt-1 text-xs text-[#525252]">Median approval to payout queue</p>
            </div>
          </div>
        </section>

        {/* Live Analytics Preview */}
        <section id="analytics" className="border-t border-[#E5E5E5] bg-[#FAFAFA] py-20">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#0A0A0A] text-balance">
                  Real-time campaign analytics
                </h2>
                <p className="mt-2 text-sm text-[#525252] max-w-[52ch]">
                  Every view, submission, and unique creator link click tracked as it happens.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace("overview")}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A] hover:text-[#FF0000] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                Inspect full dashboard
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-8 rounded-lg border border-[#E5E5E5] bg-white p-5 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#F0F0F0]">
                <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1 w-fit">
                  {(["views", "clicks", "conversions"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setMetric(item)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                        metric === item
                          ? "bg-white text-[#0A0A0A] shadow-xs"
                          : "text-[#525252] hover:text-[#0A0A0A]"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#737373] capitalize">
                      Period peak {metric} ({range})
                    </p>
                    <p className="font-mono text-2xl font-medium text-[#0A0A0A] tabular-nums">
                      {formatNumber(latestPoint[metric])}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
                    {(["7D", "30D", "90D"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRange(r)}
                        className={`px-2.5 py-1.5 font-mono text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          range === r
                            ? "bg-white text-[#0A0A0A] shadow-xs"
                            : "text-[#525252] hover:text-[#0A0A0A]"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="landingRedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF0000" stopOpacity={0.14} />
                        <stop offset="100%" stopColor="#FF0000" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#F0F0F0" vertical={false} />
                    <XAxis
                      dataKey="label"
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
                      stroke="#FF0000"
                      strokeWidth={2}
                      fill="url(#landingRedFill)"
                      activeDot={{ r: 4, fill: "#FF0000", stroke: "#FFFFFF", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-6 pt-5 border-t border-[#F0F0F0] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#525252]">
                <div className="flex items-center justify-between sm:block">
                  <span className="text-[#737373]">Video campaigns</span>
                  <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums sm:mt-0.5">
                    381.7K views · 2 active
                  </p>
                </div>
                <div className="flex items-center justify-between sm:block">
                  <span className="text-[#737373]">Photo carousels</span>
                  <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums sm:mt-0.5">
                    79.2K views · 1 active
                  </p>
                </div>
                <div className="flex items-center justify-between sm:block">
                  <span className="text-[#737373]">Unique link attribution</span>
                  <p className="font-mono text-sm font-medium text-[#0A0A0A] tabular-nums sm:mt-0.5">
                    19,090 clicks · 8.1% conv.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities — Asymmetric Bento */}
        <section id="capabilities" className="mx-auto max-w-[1240px] px-5 sm:px-8 py-20">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#0A0A0A] text-balance">
              Built for fast, measurable partnerships
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-lg border border-[#E5E5E5] bg-white p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="font-mono text-xs text-[#737373]">01. Campaigns</p>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  Video, photo, and link briefs
                </h3>
                <p className="mt-2 text-sm text-[#525252] max-w-[48ch]">
                  Publish open briefs directly to verified creators on agaseke.me, or keep campaigns
                  invite-only for selected partners.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#F0F0F0] text-sm">
                <div>
                  <p className="font-medium text-[#0A0A0A]">Video</p>
                  <p className="text-xs text-[#737373] mt-0.5">Reels, Shorts, TikTok</p>
                </div>
                <div>
                  <p className="font-medium text-[#0A0A0A]">Photo</p>
                  <p className="text-xs text-[#737373] mt-0.5">Carousels &amp; stills</p>
                </div>
                <div>
                  <p className="font-medium text-[#0A0A0A]">Link</p>
                  <p className="text-xs text-[#737373] mt-0.5">Pay per click / sale</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="font-mono text-xs text-[#737373]">02. Attribution</p>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  Unique creator links
                </h3>
                <p className="mt-2 text-sm text-[#525252]">
                  Every creator enrolled gets an individual link that logs clicks, unique visits,
                  and conversions to their profile.
                </p>
              </div>
              <div className="pt-4 border-t border-[#E5E5E5]">
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#E5E5E5] bg-white px-3 py-2.5">
                  <span className="font-mono text-xs text-[#0A0A0A] truncate">
                    agsk.me/r/tap-kigali/pat9f2
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyDemoLink}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[#FF0000] shrink-0"
                  >
                    {copiedDemo ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 font-mono text-xs text-[#737373] tabular-nums">
                  4,320 clicks · 362 conversions · $10,860 attributed
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-[#E5E5E5] bg-white p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="font-mono text-xs text-[#737373]">03. Review</p>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  Approve or reject live
                </h3>
                <p className="mt-2 text-sm text-[#525252]">
                  Inspect creator-submitted deliverables alongside live post metrics. One click
                  approves and queues payout.
                </p>
              </div>
              <div className="pt-4 border-t border-[#F0F0F0] flex items-center justify-between text-xs">
                <span className="text-[#525252]">@ericframes · Instagram Reel</span>
                <span className="font-mono text-[#15803D] font-medium tabular-nums">
                  42.8K views
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-[#E5E5E5] bg-[#0A0A0A] text-white p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="font-mono text-xs text-[#A3A3A3]">04. AI Strategy</p>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white">
                  Plan budgets and optimize live spend
                </h3>
                <p className="mt-2 text-sm text-[#D4D4D4] max-w-[48ch]">
                  Generate creator tier splits, content hooks, and reallocation steps directly from
                  your active campaign metrics.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace("ai")}
                  className="inline-flex items-center gap-2 rounded-md bg-[#FF0000] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#D90000] transition-colors whitespace-nowrap"
                >
                  Try AI strategy planner
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Verified Creators Directory Preview */}
        <section id="creators" className="border-t border-[#E5E5E5] py-20">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#0A0A0A]">
                  Verified on agaseke.me
                </h2>
                <p className="mt-2 text-sm text-[#525252]">
                  Discover vetted creators or invite partners you already work with.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace("creators")}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A] hover:text-[#FF0000] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Browse directory
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-8 overflow-x-auto border-y border-[#E5E5E5]">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E5E5] text-xs font-medium text-[#737373]">
                    <th className="py-3.5 pr-4 font-medium">Creator</th>
                    <th className="py-3.5 px-4 font-medium">Focus</th>
                    <th className="py-3.5 px-4 font-medium text-right">Followers</th>
                    <th className="py-3.5 px-4 font-medium text-right">Avg. views</th>
                    <th className="py-3.5 pl-4 font-medium text-right">Engagement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0] text-sm">
                  {featuredCreators.map((creator) => (
                    <tr
                      key={creator.id}
                      onClick={() => onEnterWorkspace("creators")}
                      className="hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <CreatorAvatar
                            name={creator.name}
                            initials={creator.initials}
                            src={creator.avatar}
                          />
                          <div>
                            <p className="font-medium text-[#0A0A0A]">{creator.name}</p>
                            <p className="font-mono text-xs text-[#737373]">
                              agaseke.me/@{creator.handle}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#525252]">
                        {creator.niche} <span aria-hidden="true">·</span> {creator.primaryPlatform}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-sm tabular-nums text-[#0A0A0A]">
                        {formatNumber(creator.followers)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-sm tabular-nums text-[#0A0A0A]">
                        {formatNumber(creator.avgViews)}
                      </td>
                      <td className="py-3.5 pl-4 text-right font-mono text-sm tabular-nums text-[#0A0A0A]">
                        {creator.engagementRate.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-[#E5E5E5] bg-[#FAFAFA] py-20">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#0A0A0A]">
                  Simple brand pricing
                </h2>
                <p className="mt-2 text-sm text-[#525252]">
                  Manage plans, wallets, and invoices directly inside your workspace.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#E5E5E5] bg-white p-1 w-fit">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    billingCycle === "monthly"
                      ? "bg-[#0A0A0A] text-white"
                      : "text-[#525252] hover:text-[#0A0A0A]"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    billingCycle === "annual"
                      ? "bg-[#0A0A0A] text-white"
                      : "text-[#525252] hover:text-[#0A0A0A]"
                  }`}
                >
                  Annual · Save 20%
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {PLANS.map((plan) => {
                const price =
                  billingCycle === "annual" ? plan.annualMonthlyPrice : plan.monthlyPrice;
                const featured = plan.id === "growth";
                return (
                  <div
                    key={plan.id}
                    className={`rounded-lg border p-7 flex flex-col justify-between bg-white ${
                      featured ? "border-[#0A0A0A]" : "border-[#E5E5E5]"
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-xl font-semibold text-[#0A0A0A]">
                          {plan.name}
                        </h3>
                        {featured && (
                          <span className="text-xs font-medium text-[#FF0000]">Recommended</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#737373]">{plan.audience}</p>
                      <div className="mt-6 flex items-baseline gap-1.5">
                        <span className="font-mono text-4xl font-medium tracking-tight text-[#0A0A0A] tabular-nums">
                          {formatCurrency(price)}
                        </span>
                        <span className="text-xs text-[#737373]">/ month</span>
                      </div>

                      <dl className="mt-6 pt-5 border-t border-[#F0F0F0] space-y-2.5 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-[#737373]">Campaigns</dt>
                          <dd className="font-medium text-[#0A0A0A]">{plan.activeCampaignLimit}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#737373]">Team seats</dt>
                          <dd className="font-mono font-medium text-[#0A0A0A] tabular-nums">
                            Up to {plan.seats}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#737373]">Tracking links</dt>
                          <dd className="font-medium text-[#0A0A0A]">{plan.trackedLinks}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#737373]">Payout fee</dt>
                          <dd className="font-medium text-[#0A0A0A]">{plan.platformFee}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#737373]">AI planner</dt>
                          <dd className="font-medium text-[#0A0A0A]">{plan.aiRuns}</dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenAuth("signup", plan.id)}
                      className={`mt-8 w-full py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                        featured
                          ? "bg-[#FF0000] text-white hover:bg-[#D90000]"
                          : "border border-[#E5E5E5] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]"
                      }`}
                    >
                      Choose {plan.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Conversion Block */}
        <section className="mx-auto max-w-[1240px] px-5 sm:px-8 py-20">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-t border-[#E5E5E5] pt-12">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0A0A0A]">
                Ready to launch your next creator campaign?
              </h2>
              <p className="mt-1.5 text-sm text-[#525252]">
                Go live on brands.agaseke.me in minutes with verified creators.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth("signup")}
                className="rounded-md bg-[#FF0000] px-5 py-3 text-sm font-medium text-white hover:bg-[#D90000] transition-colors whitespace-nowrap"
              >
                Create brand account
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E5E5] bg-white">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#737373]">
          <div className="flex items-center gap-2.5 text-[#0A0A0A]">
            <AgasekeIcon className="w-5 h-5" />
            <span className="font-display font-semibold">Agaseke for Brands</span>
            <span className="text-[#737373]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#737373]">Kigali, Rwanda</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#analytics" className="hover:text-[#0A0A0A] transition-colors">
              Analytics
            </a>
            <a href="#capabilities" className="hover:text-[#0A0A0A] transition-colors">
              Campaigns
            </a>
            <a href="#pricing" className="hover:text-[#0A0A0A] transition-colors">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth("signin")}
              className="hover:text-[#0A0A0A] transition-colors"
            >
              Sign in
            </button>
            <span>© 2026 agaseke.me</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
