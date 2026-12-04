import React, { useState } from "react";
import { X } from "lucide-react";
import { AgasekeIcon } from "./BrandMark";
import { useApp } from "../context/AppContext";
import type { PlanId } from "../types";

interface AuthModalProps {
  open: boolean;
  initialMode?: "signup" | "signin";
  selectedPlan?: PlanId;
  onClose: () => void;
  onSuccess: () => void;
}

export function AuthModal({
  open,
  initialMode = "signup",
  selectedPlan,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const { signInBrand, switchPlan } = useApp();
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [industry, setIndustry] = useState("Consumer & Retail");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError("");
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid work email address.");
      return;
    }
    if (mode === "signup" && companyName.trim().length < 2) {
      setError("Enter your company or organization name.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    signInBrand({
      email: trimmedEmail,
      companyName: mode === "signup" ? companyName.trim() : undefined,
      contactName: mode === "signup" ? contactName.trim() || "Brand Admin" : undefined,
      industry: mode === "signup" ? industry : undefined,
      isSignup: mode === "signup",
    });

    if (mode === "signup" && selectedPlan) {
      switchPlan(selectedPlan, "monthly");
    }

    onSuccess();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-lg border border-[#E5E5E5] bg-white p-6 sm:p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AgasekeIcon className="w-6 h-6" />
            <span className="font-display text-sm font-semibold tracking-tight text-[#0A0A0A]">
              brands.agaseke.me
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#737373] hover:text-[#0A0A0A] rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6">
          <h2
            id="auth-modal-title"
            className="font-display text-2xl font-semibold tracking-tight text-[#0A0A0A]"
          >
            {mode === "signup" ? "Create brand account" : "Sign in to workspace"}
          </h2>
          <p className="mt-1.5 text-sm text-[#525252]">
            {mode === "signup"
              ? "For companies and organizations only. Creators stay on agaseke.me."
              : "Access your campaigns, tracking links, and creator reviews."}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-md bg-[#F5F5F5] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            className={`py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === "signup"
                ? "bg-white text-[#0A0A0A] shadow-xs"
                : "text-[#525252] hover:text-[#0A0A0A]"
            }`}
          >
            Sign up
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError("");
            }}
            className={`py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === "signin"
                ? "bg-white text-[#0A0A0A] shadow-xs"
                : "text-[#525252] hover:text-[#0A0A0A]"
            }`}
          >
            Sign in
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
          {mode === "signup" && (
            <>
              <div>
                <label
                  htmlFor="auth-company"
                  className="block text-xs font-medium text-[#0A0A0A] mb-1.5"
                >
                  Company name
                </label>
                <input
                  id="auth-company"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Kinya Pay & Roasters"
                  className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="auth-contact"
                    className="block text-xs font-medium text-[#0A0A0A] mb-1.5"
                  >
                    Your name
                  </label>
                  <input
                    id="auth-contact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Aline Uwimana"
                    className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-industry"
                    className="block text-xs font-medium text-[#0A0A0A] mb-1.5"
                  >
                    Industry
                  </label>
                  <select
                    id="auth-industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                  >
                    <option>Consumer & Retail</option>
                    <option>Fintech & Banking</option>
                    <option>Telecom & Tech</option>
                    <option>Food & Beverage</option>
                    <option>Fashion & Beauty</option>
                    <option>Agency / Non-profit</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
              Work email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[#0A0A0A] mb-1.5"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-11 rounded-md bg-[#FF0000] text-sm font-medium text-white hover:bg-[#D90000] transition-colors mt-1"
          >
            {mode === "signup"
              ? selectedPlan
                ? `Start with ${selectedPlan.charAt(0).toUpperCase() + selectedPlan.slice(1)}`
                : "Create brand account"
              : "Sign in"}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#F0F0F0] flex items-center justify-between text-xs text-[#737373]">
          <span>Want to inspect first?</span>
          <button
            type="button"
            onClick={() => {
              onSuccess();
              onClose();
            }}
            className="font-medium text-[#0A0A0A] hover:text-[#FF0000] transition-colors"
          >
            Enter demo workspace →
          </button>
        </div>
      </div>
    </div>
  );
}
