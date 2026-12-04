import React, { useState } from "react";
import { CreditCard, Download, Plus, Smartphone, Trash2, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { PLANS } from "../lib/seed";
import {
  downloadInvoiceReceipt,
  formatCurrency,
  formatShortDate,
} from "../lib/format";
import type { BillingCycle, PlanId } from "../types";

export function BillingView() {
  const {
    state,
    switchPlan,
    topUpWallet,
    addPaymentMethod,
    setDefaultPaymentMethod,
    removePaymentMethod,
    updateBillingDetails,
    notify,
  } = useApp();

  const { billing, account } = state;
  const currentPlan = PLANS.find((p) => p.id === billing.planId) || PLANS[1];
  const activeCampaignCount = state.campaigns.filter((c) => c.status === "active").length;
  const maxCampaigns = billing.planId === "starter" ? 3 : billing.planId === "growth" ? 15 : 99;

  const [cyclePreview, setCyclePreview] = useState<BillingCycle>(billing.cycle);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("2500");
  const [topUpMethodId, setTopUpMethodId] = useState(
    billing.paymentMethods.find((m) => m.isDefault)?.id || billing.paymentMethods[0]?.id || ""
  );

  const [addPmOpen, setAddPmOpen] = useState(false);
  const [pmKind, setPmKind] = useState<"card" | "momo">("card");
  const [pmLabel, setPmLabel] = useState("");
  const [pmBrand, setPmBrand] = useState("Visa");
  const [pmNumber, setPmNumber] = useState("");
  const [pmExpiry, setPmExpiry] = useState("10/29");

  // Company billing details form
  const [companyName, setCompanyName] = useState(account.companyName);
  const [taxId, setTaxId] = useState(account.taxId);
  const [billingAddress, setBillingAddress] = useState(account.billingAddress);
  const [email, setEmail] = useState(account.email);

  const handleTopUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(topUpAmount);
    if (!Number.isFinite(num) || num < 50) return;
    topUpWallet(num, topUpMethodId);
    setTopUpOpen(false);
  };

  const handleAddPm = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = pmNumber.replace(/\D/g, "");
    if (digits.length < 4) return;
    addPaymentMethod({
      kind: pmKind,
      label: pmLabel.trim() || (pmKind === "momo" ? `${pmBrand} Wallet` : `${pmBrand} Card`),
      brand: pmBrand,
      last4: digits.slice(-4),
      expiry: pmKind === "card" ? pmExpiry : undefined,
    });
    setAddPmOpen(false);
    setPmLabel("");
    setPmNumber("");
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    updateBillingDetails({ companyName, taxId, billingAddress, email });
  };

  const handlePlanChange = (planId: PlanId) => {
    if (planId === billing.planId && cyclePreview === billing.cycle) return;
    switchPlan(planId, cyclePreview);
  };

  return (
    <div className="space-y-8">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#E5E5E5] rounded-lg bg-white divide-y md:divide-y-0 md:divide-x divide-[#E5E5E5]">
        <div className="p-5 flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs text-[#737373]">Current subscription</p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-[#0A0A0A]">
              {currentPlan.name}
            </p>
            <p className="mt-0.5 font-mono text-xs text-[#525252] tabular-nums">
              {formatCurrency(
                billing.cycle === "annual"
                  ? currentPlan.annualMonthlyPrice
                  : currentPlan.monthlyPrice
              )}
              /mo · billed {billing.cycle}
            </p>
          </div>
          <p className="text-xs text-[#737373]">
            Renews {formatShortDate(billing.renewalDate)}
          </p>
        </div>

        <div className="p-5 flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs text-[#737373]">Creator payout wallet</p>
            <p className="mt-1.5 font-mono text-2xl font-medium text-[#0A0A0A] tabular-nums">
              {formatCurrency(billing.walletBalance, 2)}
            </p>
            <p className="mt-0.5 font-mono text-xs text-[#737373] tabular-nums">
              {formatCurrency(billing.escrowedBalance)} reserved for active briefs
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTopUpOpen(true)}
            className="w-fit inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Top up funds
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#737373]">Usage quotas</p>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-[#525252]">Active campaigns</span>
              <span className="font-mono text-[#0A0A0A] tabular-nums">
                {activeCampaignCount} / {billing.planId === "enterprise" ? "∞" : maxCampaigns}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 bg-[#F0F0F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0A0A0A] rounded-full"
                style={{
                  width: `${
                    billing.planId === "enterprise"
                      ? 18
                      : Math.min(100, (activeCampaignCount / maxCampaigns) * 100)
                  }%`,
                }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-[#525252]">Team seats</span>
              <span className="font-mono text-[#0A0A0A] tabular-nums">
                {billing.seatsUsed} / {currentPlan.seats}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 bg-[#F0F0F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0A0A0A] rounded-full"
                style={{ width: `${Math.min(100, (billing.seatsUsed / currentPlan.seats) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Plan Switcher */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">Plans</h2>
          <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1 w-fit">
            <button
              type="button"
              onClick={() => setCyclePreview("monthly")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                cyclePreview === "monthly"
                  ? "bg-white text-[#0A0A0A] shadow-xs"
                  : "text-[#525252] hover:text-[#0A0A0A]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCyclePreview("annual")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                cyclePreview === "annual"
                  ? "bg-white text-[#0A0A0A] shadow-xs"
                  : "text-[#525252] hover:text-[#0A0A0A]"
              }`}
            >
              Annual · Save 20%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {PLANS.map((plan) => {
            const isCurrent = plan.id === billing.planId && cyclePreview === billing.cycle;
            const unit = cyclePreview === "annual" ? plan.annualMonthlyPrice : plan.monthlyPrice;
            return (
              <div
                key={plan.id}
                className={`rounded-lg border bg-white p-5 flex flex-col justify-between ${
                  isCurrent ? "border-[#0A0A0A]" : "border-[#E5E5E5]"
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-xs font-medium text-[#15803D]">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-[#737373] mt-0.5">{plan.audience}</p>
                  <p className="mt-4 font-mono text-2xl font-medium text-[#0A0A0A] tabular-nums">
                    {formatCurrency(unit)}
                    <span className="text-xs font-sans text-[#737373]"> / mo</span>
                  </p>
                  <p className="mt-3 text-xs text-[#525252] leading-relaxed">
                    {plan.activeCampaignLimit} · {plan.seats} seats · {plan.platformFee} ·{" "}
                    {plan.aiRuns}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handlePlanChange(plan.id)}
                  className={`mt-5 w-full h-9 rounded-md text-xs font-medium transition-colors ${
                    isCurrent
                      ? "bg-[#F5F5F5] text-[#737373] cursor-default"
                      : "border border-[#E5E5E5] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]"
                  }`}
                >
                  {isCurrent ? "Current plan" : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment Methods & Company Billing Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F0F0F0] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#0A0A0A]">Payment methods</h2>
            <button
              type="button"
              onClick={() => setAddPmOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add method
            </button>
          </div>
          <ul className="divide-y divide-[#F0F0F0]">
            {billing.paymentMethods.map((pm) => (
              <li key={pm.id} className="px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {pm.kind === "momo" ? (
                    <Smartphone className="w-4 h-4 text-[#525252] shrink-0" />
                  ) : (
                    <CreditCard className="w-4 h-4 text-[#525252] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0A0A0A] truncate">
                      {pm.label}{" "}
                      <span className="font-mono text-xs font-normal text-[#737373]">
                        •••• {pm.last4}
                      </span>
                    </p>
                    <p className="text-xs text-[#737373]">
                      {pm.brand}
                      {pm.expiry ? ` · Exp ${pm.expiry}` : " · Mobile Money"}
                      {pm.isDefault ? " · Default" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {!pm.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDefaultPaymentMethod(pm.id)}
                      className="text-xs font-medium text-[#525252] hover:text-[#0A0A0A]"
                    >
                      Set default
                    </button>
                  )}
                  {billing.paymentMethods.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePaymentMethod(pm.id)}
                      aria-label={`Remove ${pm.label}`}
                      className="text-[#737373] hover:text-[#B91C1C] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <form
          onSubmit={handleSaveDetails}
          className="lg:col-span-6 rounded-lg border border-[#E5E5E5] bg-white p-5 space-y-3.5"
        >
          <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
            Invoice &amp; tax details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bill-co" className="block text-xs text-[#737373] mb-1">
                Legal entity
              </label>
              <input
                id="bill-co"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full h-9 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bill-tin" className="block text-xs text-[#737373] mb-1">
                Tax ID / TIN
              </label>
              <input
                id="bill-tin"
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full h-9 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="bill-email" className="block text-xs text-[#737373] mb-1">
              Billing email
            </label>
            <input
              id="bill-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-9 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="bill-addr" className="block text-xs text-[#737373] mb-1">
              Address
            </label>
            <input
              id="bill-addr"
              type="text"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              className="w-full h-9 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              className="h-9 rounded-md bg-[#0A0A0A] px-4 text-xs font-medium text-white hover:bg-[#262626] transition-colors"
            >
              Save billing details
            </button>
          </div>
        </form>
      </div>

      {/* Invoices Table */}
      <section className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F0F0F0]">
          <h2 className="font-display text-base font-semibold text-[#0A0A0A]">Invoices</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#F0F0F0] bg-[#FAFAFA] text-xs text-[#737373]">
                <th className="py-3 pl-5 pr-3 font-medium">Invoice</th>
                <th className="py-3 px-3 font-medium">Date</th>
                <th className="py-3 px-3 font-medium">Description</th>
                <th className="py-3 px-3 font-medium">Method</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium text-right">Amount</th>
                <th className="py-3 pl-3 pr-5 font-medium text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {billing.invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#FAFAFA] transition-colors">
                  <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-[#0A0A0A]">{inv.id}</td>
                  <td className="py-3.5 px-3 text-xs text-[#525252] tabular-nums">
                    {formatShortDate(inv.date)}
                  </td>
                  <td className="py-3.5 px-3 text-sm text-[#0A0A0A]">{inv.description}</td>
                  <td className="py-3.5 px-3 text-xs text-[#525252]">{inv.method}</td>
                  <td className="py-3.5 px-3 text-xs font-medium text-[#15803D] capitalize">
                    {inv.status}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                    {formatCurrency(inv.amount, 2)}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        downloadInvoiceReceipt({
                          ...inv,
                          companyName: account.companyName,
                          brandUsername: account.username,
                          billingAddress: account.billingAddress,
                          taxId: account.taxId,
                          email: account.email,
                        });
                        notify(`Downloaded ${inv.id}.txt`);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[#0A0A0A]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top Up Modal */}
      {topUpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTopUpOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-lg border border-[#E5E5E5] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Top up payout wallet
              </h3>
              <button
                type="button"
                onClick={() => setTopUpOpen(false)}
                aria-label="Close"
                className="p-1 text-[#737373] hover:text-[#0A0A0A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTopUpSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="tu-amt" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                  Amount (USD)
                </label>
                <input
                  id="tu-amt"
                  type="number"
                  min={50}
                  step={50}
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-sm tabular-nums focus:border-[#0A0A0A] focus:outline-none"
                />
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {["500", "1000", "2500", "5000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTopUpAmount(preset)}
                      className="py-1 rounded border border-[#E5E5E5] font-mono text-xs text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="tu-pm" className="block text-xs font-medium text-[#0A0A0A] mb-1.5">
                  Payment method
                </label>
                <select
                  id="tu-pm"
                  value={topUpMethodId}
                  onChange={(e) => setTopUpMethodId(e.target.value)}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm focus:border-[#0A0A0A] focus:outline-none"
                >
                  {billing.paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label} •••• {pm.last4}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-md bg-[var(--brand-primary)] text-sm font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-colors"
              >
                Add {formatCurrency(Number(topUpAmount) || 0)}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Payment Method Modal */}
      {addPmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddPmOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-lg border border-[#E5E5E5] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Add payment method
              </h3>
              <button
                type="button"
                onClick={() => setAddPmOpen(false)}
                aria-label="Close"
                className="p-1 text-[#737373] hover:text-[#0A0A0A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-md bg-[#F5F5F5] p-1">
              <button
                type="button"
                onClick={() => {
                  setPmKind("card");
                  setPmBrand("Visa");
                }}
                className={`py-1.5 text-xs font-medium rounded ${
                  pmKind === "card" ? "bg-white text-[#0A0A0A] shadow-xs" : "text-[#525252]"
                }`}
              >
                Card
              </button>
              <button
                type="button"
                onClick={() => {
                  setPmKind("momo");
                  setPmBrand("MTN MoMo");
                }}
                className={`py-1.5 text-xs font-medium rounded ${
                  pmKind === "momo" ? "bg-white text-[#0A0A0A] shadow-xs" : "text-[#525252]"
                }`}
              >
                Mobile Money
              </button>
            </div>
            <form onSubmit={handleAddPm} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="pm-brand" className="block text-xs font-medium text-[#0A0A0A] mb-1">
                  Provider
                </label>
                <select
                  id="pm-brand"
                  value={pmBrand}
                  onChange={(e) => setPmBrand(e.target.value)}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm"
                >
                  {pmKind === "card" ? (
                    <>
                      <option>Visa</option>
                      <option>Mastercard</option>
                    </>
                  ) : (
                    <>
                      <option>MTN MoMo</option>
                      <option>Airtel Money</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="pm-label" className="block text-xs font-medium text-[#0A0A0A] mb-1">
                  Label
                </label>
                <input
                  id="pm-label"
                  type="text"
                  value={pmLabel}
                  onChange={(e) => setPmLabel(e.target.value)}
                  placeholder={pmKind === "card" ? "Marketing Mastercard" : "Finance MoMo"}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <div className={pmKind === "card" ? "grid grid-cols-3 gap-2" : ""}>
                <div className={pmKind === "card" ? "col-span-2" : ""}>
                  <label htmlFor="pm-num" className="block text-xs font-medium text-[#0A0A0A] mb-1">
                    {pmKind === "card" ? "Last 4 digits" : "Phone number"}
                  </label>
                  <input
                    id="pm-num"
                    type="text"
                    required
                    value={pmNumber}
                    onChange={(e) => setPmNumber(e.target.value)}
                    placeholder={pmKind === "card" ? "9012" : "+250 788 000 123"}
                    className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs"
                  />
                </div>
                {pmKind === "card" && (
                  <div>
                    <label htmlFor="pm-exp" className="block text-xs font-medium text-[#0A0A0A] mb-1">
                      Expiry
                    </label>
                    <input
                      id="pm-exp"
                      type="text"
                      value={pmExpiry}
                      onChange={(e) => setPmExpiry(e.target.value)}
                      placeholder="10/29"
                      className="w-full h-10 rounded-md border border-[#E5E5E5] px-2.5 font-mono text-xs"
                    />
                  </div>
                )}
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-md bg-[#0A0A0A] text-sm font-medium text-white hover:bg-[#262626]"
              >
                Save method
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
