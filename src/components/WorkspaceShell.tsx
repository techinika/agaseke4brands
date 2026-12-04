import React, { useEffect, useState } from "react";
import {
  Activity,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandMark";
import { useApp } from "../context/AppContext";
import { formatBrandSenderEmail, resolveBrandTheme } from "../lib/brandKit";
import { OverviewView } from "./OverviewView";
import { CampaignsView } from "./CampaignsView";
import { CampaignDetailView, type CampaignSubTab } from "./CampaignDetailView";
import { CreatorsView } from "./CreatorsView";
import { AiStudioView } from "./AiStudioView";
import { BillingView } from "./BillingView";
import { BrandKitView } from "./BrandKitView";
import { ActivityLogView } from "./ActivityLogView";
import { CreateCampaignModal } from "./CreateCampaignModal";
import type { CampaignDraftPrefill, WorkspaceTab } from "../types";

interface WorkspaceShellProps {
  initialTab?: WorkspaceTab;
  onExitToHome: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "creators", label: "Creators", icon: Users },
  { id: "ai", label: "AI Planner", icon: Sparkles },
  { id: "brandkit", label: "Brand kit", icon: Palette },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "activity", label: "Activity log", icon: Activity },
];

export function WorkspaceShell({
  initialTab = "overview",
  onExitToHome,
}: WorkspaceShellProps) {
  const {
    state,
    signOutBrand,
    resetDemoData,
    resendVerificationEmail,
    refreshVerificationStatus,
  } = useApp();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [campaignSubTab, setCampaignSubTab] = useState<CampaignSubTab>("submissions");
  const [createOpen, setCreateOpen] = useState(false);
  const [draftPrefill, setDraftPrefill] = useState<CampaignDraftPrefill | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);

  const pendingReviewsCount = state.submissions.filter((s) => s.status === "pending").length;
  const selectedCampaign = selectedCampaignId
    ? state.campaigns.find((c) => c.id === selectedCampaignId)
    : null;

  const brandTheme = resolveBrandTheme(state.account);
  const brandSenderEmail = formatBrandSenderEmail(state.account.username);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--brand-primary", brandTheme.primary);
    root.style.setProperty("--brand-primary-hover", brandTheme.hover);
    root.style.setProperty("--brand-primary-fg", brandTheme.foreground);
    root.style.setProperty("--brand-primary-soft", brandTheme.soft);
    return () => {
      root.style.setProperty("--brand-primary", "#FF0000");
      root.style.setProperty("--brand-primary-hover", "#D90000");
      root.style.setProperty("--brand-primary-fg", "#FFFFFF");
      root.style.setProperty("--brand-primary-soft", "rgba(255, 0, 0, 0.08)");
    };
  }, [brandTheme.primary, brandTheme.hover, brandTheme.foreground, brandTheme.soft]);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${state.account.companyName} — Creator Portal`;
    return () => {
      document.title = prevTitle;
    };
  }, [state.account.companyName]);

  const handleSelectNav = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setSelectedCampaignId(null);
    setMobileOpen(false);
  };

  const handleOpenCampaign = (campaignId: string, subTab: CampaignSubTab = "submissions") => {
    setActiveTab("campaigns");
    setSelectedCampaignId(campaignId);
    setCampaignSubTab(subTab);
    setMobileOpen(false);
  };

  const handleCreateFromAi = (prefill: CampaignDraftPrefill) => {
    setDraftPrefill(prefill);
    setCreateOpen(true);
  };

  const currentTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Overview";

  const modeLabel =
    state.account.authMode === "firebase_verified"
      ? "Firestore live"
      : state.account.authMode === "firebase_unverified"
      ? "Verification required"
      : "Demo workspace";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#FAFAFA] border-r border-[#E5E5E5]">
      <div>
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E5E5] gap-2">
          <button
            type="button"
            onClick={() => handleSelectNav("overview")}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <BrandLogo
              logoUrl={state.account.logoUrl}
              companyName={state.account.companyName}
              primaryColor={brandTheme.primary}
              size="md"
            />
            <div className="min-w-0">
              <span className="block font-display text-[14px] font-semibold tracking-tight text-[#0A0A0A] truncate">
                {state.account.companyName}
              </span>
              <span className="block font-mono text-[10px] text-[#737373] truncate">
                {brandSenderEmail}
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1 text-[#737373] hover:text-[#0A0A0A] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="p-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between rounded-md px-3 py-2.5 text-sm transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white text-[#0A0A0A] font-medium border border-[#E5E5E5]"
                    : "text-[#525252] hover:text-[#0A0A0A] hover:bg-[#F0F0F0]/70 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-[var(--brand-primary)]" : "text-[#737373]"
                    }`}
                  />
                  {item.label}
                </span>
                {item.id === "campaigns" && pendingReviewsCount > 0 && (
                  <span className="font-mono text-[11px] font-medium text-[var(--brand-primary)] tabular-nums">
                    {pendingReviewsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom account & utility section */}
      <div className="p-4 border-t border-[#E5E5E5] space-y-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0A0A0A] truncate">
            {state.account.contactName}
          </p>
          <p className="font-mono text-[11px] text-[#737373] truncate">{brandSenderEmail}</p>
          <p className="mt-1 font-mono text-[10px] text-[#737373]">{modeLabel}</p>
        </div>
        <div className="flex flex-col gap-1 text-xs text-[#525252]">
          <button
            type="button"
            onClick={onExitToHome}
            className="flex items-center gap-2 py-1 hover:text-[#0A0A0A] transition-colors text-left"
          >
            <Globe className="w-3.5 h-3.5 text-[#737373]" />
            Homepage
          </button>
          {state.account.authMode === "demo" && (
            <button
              type="button"
              onClick={resetDemoData}
              className="flex items-center gap-2 py-1 hover:text-[#0A0A0A] transition-colors text-left"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#737373]" />
              Reset sample data
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void signOutBrand().then(() => onExitToHome());
            }}
            className="flex items-center gap-2 py-1 hover:text-[#B91C1C] transition-colors text-left"
          >
            <LogOut className="w-3.5 h-3.5 text-[#737373]" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0A0A0A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[244px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/40 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-[264px] h-full shadow-2xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#E5E5E5] bg-white px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#0A0A0A] rounded-md hover:bg-[#F5F5F5]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (selectedCampaign) setSelectedCampaignId(null);
                }}
                className={`font-display font-semibold tracking-tight whitespace-nowrap ${
                  selectedCampaign
                    ? "text-[#737373] hover:text-[#0A0A0A]"
                    : "text-[#0A0A0A] cursor-default"
                }`}
              >
                {currentTabLabel}
              </button>
              {selectedCampaign && (
                <>
                  <span className="text-[#D4D4D4]" aria-hidden="true">
                    /
                  </span>
                  <span className="font-medium text-[#0A0A0A] truncate">
                    {selectedCampaign.title}
                  </span>
                </>
              )}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftPrefill(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New campaign
          </button>
        </header>

        {state.account.authMode === "firebase_unverified" && (
          <div className="border-b border-[#E5E5E5] bg-[#FFF7ED] px-4 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#7C2D12]">
              Verify <span className="font-mono font-medium">{state.account.email}</span> via the
              link sent to your work inbox to enable live Firestore persistence.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resendingEmail}
                onClick={() => {
                  setResendingEmail(true);
                  void resendVerificationEmail().finally(() => setResendingEmail(false));
                }}
                className="rounded-md border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-50 whitespace-nowrap"
              >
                {resendingEmail ? "Sending..." : "Resend link"}
              </button>
              <button
                type="button"
                disabled={checkingVerify}
                onClick={() => {
                  setCheckingVerify(true);
                  void refreshVerificationStatus().finally(() => setCheckingVerify(false));
                }}
                className="rounded-md bg-[#0A0A0A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50 whitespace-nowrap"
              >
                {checkingVerify ? "Checking..." : "I've verified"}
              </button>
            </div>
          </div>
        )}

        {/* Viewport Canvas */}
        <main className="flex-1 mx-auto w-full max-w-[1220px] px-4 sm:px-8 py-6 sm:py-8">
          {activeTab === "overview" && (
            <OverviewView
              onSelectCampaign={handleOpenCampaign}
              onNavigate={handleSelectNav}
              onOpenCreateCampaign={() => {
                setDraftPrefill(null);
                setCreateOpen(true);
              }}
            />
          )}

          {activeTab === "campaigns" && !selectedCampaignId && (
            <CampaignsView
              onSelectCampaign={(id) => handleOpenCampaign(id, "submissions")}
              onOpenCreate={() => {
                setDraftPrefill(null);
                setCreateOpen(true);
              }}
            />
          )}

          {activeTab === "campaigns" && selectedCampaignId && (
            <CampaignDetailView
              campaignId={selectedCampaignId}
              initialSubTab={campaignSubTab}
              onBack={() => setSelectedCampaignId(null)}
            />
          )}

          {activeTab === "creators" && <CreatorsView />}

          {activeTab === "ai" && <AiStudioView onCreateFromPlan={handleCreateFromAi} />}

          {activeTab === "brandkit" && <BrandKitView />}

          {activeTab === "billing" && <BillingView />}

          {activeTab === "activity" && <ActivityLogView />}
        </main>
      </div>

      <CreateCampaignModal
        open={createOpen}
        prefill={draftPrefill}
        onClose={() => {
          setCreateOpen(false);
          setDraftPrefill(null);
        }}
        onCreated={(id) => handleOpenCampaign(id, "links")}
      />
    </div>
  );
}
