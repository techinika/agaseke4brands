import React, { useEffect, useRef, useState } from "react";
import { AppProvider, useApp } from "./context/AppContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LandingPage } from "./components/LandingPage";
import { WorkspaceShell } from "./components/WorkspaceShell";
import { AuthModal } from "./components/AuthModal";
import { ToastShelf } from "./components/ToastShelf";
import type { PlanId, WorkspaceTab } from "./types";

function RouterShell() {
  const { state, authReady, enterDemoWorkspace } = useApp();
  const [view, setView] = useState<"landing" | "workspace">(() =>
    state.account.authenticated ? "workspace" : "landing"
  );
  const [initialTab, setInitialTab] = useState<WorkspaceTab>("overview");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [selectedPlan, setSelectedPlan] = useState<PlanId | undefined>(undefined);
  const didAutoRedirectRef = useRef(false);

  // If Firebase already has an authenticated brand session on mount, enter workspace cleanly once
  useEffect(() => {
    if (!authReady || didAutoRedirectRef.current) return;
    if (state.account.authMode !== "demo" && state.account.firebaseUid) {
      didAutoRedirectRef.current = true;
      setView("workspace");
    }
  }, [authReady, state.account.authMode, state.account.firebaseUid]);

  const handleOpenAuth = (mode: "signup" | "signin", planId?: PlanId) => {
    setAuthMode(mode);
    setSelectedPlan(planId);
    setAuthOpen(true);
  };

  const handleEnterDemoWorkspace = (tab: WorkspaceTab = "overview") => {
    enterDemoWorkspace();
    setInitialTab(tab);
    setView("workspace");
    window.scrollTo({ top: 0 });
  };

  const handleEnterAuthenticatedWorkspace = (tab: WorkspaceTab = "overview") => {
    setInitialTab(tab);
    setView("workspace");
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {view === "landing" ? (
        <LandingPage
          onOpenAuth={handleOpenAuth}
          onEnterWorkspace={(tab) => handleEnterDemoWorkspace(tab || "overview")}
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
        onSuccess={() => handleEnterAuthenticatedWorkspace("overview")}
        onEnterDemo={() => handleEnterDemoWorkspace("overview")}
      />

      <ToastShelf />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <RouterShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
