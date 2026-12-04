import React, { useState } from "react";
import { AppProvider, useApp } from "./context/AppContext";
import { LandingPage } from "./components/LandingPage";
import { WorkspaceShell } from "./components/WorkspaceShell";
import { AuthModal } from "./components/AuthModal";
import { ToastShelf } from "./components/ToastShelf";
import type { PlanId, WorkspaceTab } from "./types";

function RouterShell() {
  const { state, enterDemoWorkspace } = useApp();
  const [view, setView] = useState<"landing" | "workspace">(() =>
    state.account.authenticated ? "workspace" : "landing"
  );
  const [initialTab, setInitialTab] = useState<WorkspaceTab>("overview");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [selectedPlan, setSelectedPlan] = useState<PlanId | undefined>(undefined);

  const handleOpenAuth = (mode: "signup" | "signin", planId?: PlanId) => {
    setAuthMode(mode);
    setSelectedPlan(planId);
    setAuthOpen(true);
  };

  const handleEnterWorkspace = (tab: WorkspaceTab = "overview") => {
    enterDemoWorkspace();
    setInitialTab(tab);
    setView("workspace");
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {view === "landing" ? (
        <LandingPage
          onOpenAuth={handleOpenAuth}
          onEnterWorkspace={(tab) => handleEnterWorkspace(tab || "overview")}
        />
      ) : (
        <WorkspaceShell
          key={initialTab}
          initialTab={initialTab}
          onExitToHome={() => {
            setView("landing");
            window.scrollTo({ top: 0 });
          }}
        />
      )}

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        selectedPlan={selectedPlan}
        onClose={() => setAuthOpen(false)}
        onSuccess={() => handleEnterWorkspace("overview")}
      />

      <ToastShelf />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <RouterShell />
    </AppProvider>
  );
}
