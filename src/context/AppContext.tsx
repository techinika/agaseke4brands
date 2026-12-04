import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type {
  ActivityCategory,
  ActivityEvent,
  AppState,
  BillingCycle,
  Campaign,
  CampaignStatus,
  CampaignType,
  CampaignVisibility,
  Creator,
  PaymentMethod,
  PlanId,
  TrackingLink,
} from "../types";
import { INITIAL_STATE, PLANS } from "../lib/seed";
import { generateLinkCode, slugify } from "../lib/format";

const STORAGE_KEY = "agaseke_brands_workspace_v1";

interface ToastMessage {
  id: string;
  text: string;
  tone?: "default" | "success" | "error";
}

interface AppContextValue {
  state: AppState;
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: (id: string) => void;
  signInBrand: (params: {
    companyName?: string;
    contactName?: string;
    email: string;
    industry?: string;
    isSignup?: boolean;
  }) => void;
  enterDemoWorkspace: () => void;
  signOutBrand: () => void;
  resetDemoData: () => void;
  createCampaign: (input: {
    title: string;
    type: CampaignType;
    visibility: CampaignVisibility;
    objective: Campaign["objective"];
    budget: number;
    payoutModel: Campaign["payoutModel"];
    payoutRate: number;
    destinationUrl?: string;
    brief: string;
    deliverables: string[];
    startDate: string;
    endDate: string;
    status: "active" | "draft";
    initialCreatorIds?: string[];
  }) => Campaign;
  updateCampaignStatus: (campaignId: string, status: CampaignStatus) => void;
  reviewSubmission: (submissionId: string, decision: "approved" | "rejected", note?: string) => void;
  respondToApplication: (applicationId: string, decision: "accepted" | "declined") => void;
  generateTrackingLink: (campaignId: string, creatorId: string) => TrackingLink | null;
  toggleTrackingLink: (linkId: string) => void;
  simulateLinkClick: (linkId: string, withConversion?: boolean) => void;
  inviteCreatorToCampaign: (creatorId: string, campaignId: string) => void;
  inviteExternalCreator: (input: {
    name: string;
    handle: string;
    email: string;
    platform: Creator["primaryPlatform"];
    niche: string;
    campaignId?: string;
  }) => Creator;
  switchPlan: (planId: PlanId, cycle: BillingCycle) => void;
  topUpWallet: (amount: number, paymentMethodId: string) => void;
  addPaymentMethod: (input: {
    kind: "card" | "momo";
    label: string;
    brand: string;
    last4: string;
    expiry?: string;
  }) => void;
  setDefaultPaymentMethod: (methodId: string) => void;
  removePaymentMethod: (methodId: string) => void;
  updateBillingDetails: (input: {
    companyName: string;
    taxId: string;
    billingAddress: string;
    email: string;
  }) => void;
  logCustomActivity: (category: ActivityCategory, action: string, target: string, detail: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.campaigns) || !parsed.billing) {
      return INITIAL_STATE;
    }
    return parsed;
  } catch {
    return INITIAL_STATE;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastMessage["tone"] = "default") => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const buildActivity = (
    current: AppState,
    category: ActivityCategory,
    action: string,
    target: string,
    detail: string
  ): ActivityEvent => ({
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    actor: current.account.contactName,
    actorRole: "Admin",
    category,
    action,
    target,
    detail,
    ipAddress: "197.243.44.109",
  });

  const logCustomActivity = useCallback(
    (category: ActivityCategory, action: string, target: string, detail: string) => {
      setState((prev) => ({
        ...prev,
        activityLog: [buildActivity(prev, category, action, target, detail), ...prev.activityLog],
      }));
    },
    []
  );

  const signInBrand = useCallback(
    (params: {
      companyName?: string;
      contactName?: string;
      email: string;
      industry?: string;
      isSignup?: boolean;
    }) => {
      setState((prev) => {
        const updatedAccount = {
          ...prev.account,
          companyName: params.companyName?.trim() || prev.account.companyName,
          contactName: params.contactName?.trim() || prev.account.contactName,
          email: params.email.trim(),
          industry: params.industry?.trim() || prev.account.industry,
          authenticated: true,
        };
        const event: ActivityEvent = {
          id: `act_${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: updatedAccount.contactName,
          actorRole: "Admin",
          category: "account",
          action: params.isSignup ? "Brand account created" : "Signed in",
          target: updatedAccount.companyName,
          detail: `${updatedAccount.email} accessed brands.agaseke.me workspace.`,
          ipAddress: "197.243.44.109",
        };
        return {
          ...prev,
          account: updatedAccount,
          activityLog: [event, ...prev.activityLog],
        };
      });
      notify(params.isSignup ? "Brand workspace created." : "Signed in to workspace.", "success");
    },
    [notify]
  );

  const enterDemoWorkspace = useCallback(() => {
    setState((prev) => {
      if (prev.account.authenticated) return prev;
      const event = buildActivity(
        prev,
        "account",
        "Workspace opened",
        prev.account.companyName,
        "Entered interactive brand workspace."
      );
      return {
        ...prev,
        account: { ...prev.account, authenticated: true },
        activityLog: [event, ...prev.activityLog],
      };
    });
  }, []);

  const signOutBrand = useCallback(() => {
    setState((prev) => ({
      ...prev,
      account: { ...prev.account, authenticated: false },
      activityLog: [
        buildActivity(
          prev,
          "account",
          "Signed out",
          prev.account.companyName,
          `${prev.account.email} ended workspace session.`
        ),
        ...prev.activityLog,
      ],
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      ...INITIAL_STATE,
      account: { ...INITIAL_STATE.account, authenticated: true },
    });
    notify("Workspace reset to initial sample data.");
  }, [notify]);

  const createCampaign = useCallback(
    (input: {
      title: string;
      type: CampaignType;
      visibility: CampaignVisibility;
      objective: Campaign["objective"];
      budget: number;
      payoutModel: Campaign["payoutModel"];
      payoutRate: number;
      destinationUrl?: string;
      brief: string;
      deliverables: string[];
      startDate: string;
      endDate: string;
      status: "active" | "draft";
      initialCreatorIds?: string[];
    }): Campaign => {
      const slug = slugify(input.title);
      const id = `cmp_${Date.now()}`;
      const createdAt = new Date().toISOString();
      const enrolledCreatorIds = input.initialCreatorIds ?? [];
      const newCampaign: Campaign = {
        id,
        slug,
        title: input.title.trim(),
        type: input.type,
        status: input.status,
        visibility: input.visibility,
        objective: input.objective,
        budget: input.budget,
        spent: 0,
        payoutModel: input.payoutModel,
        payoutRate: input.payoutRate,
        destinationUrl: input.destinationUrl?.trim() || `https://kinyapay.rw/${slug}`,
        brief: input.brief.trim(),
        deliverables: input.deliverables.filter((d) => d.trim().length > 0),
        startDate: input.startDate,
        endDate: input.endDate,
        createdAt,
        enrolledCreatorIds,
        series: [
          { date: "Nov 14", views: 0, clicks: 0, conversions: 0, spend: 0 },
          { date: "Nov 18", views: 0, clicks: 0, conversions: 0, spend: 0 },
          { date: "Nov 22", views: 0, clicks: 0, conversions: 0, spend: 0 },
          { date: "Nov 26", views: 0, clicks: 0, conversions: 0, spend: 0 },
          { date: "Nov 30", views: 0, clicks: 0, conversions: 0, spend: 0 },
          { date: "Dec 04", views: 0, clicks: 0, conversions: 0, spend: 0 },
        ],
      };

      setState((prev) => {
        const autoLinks: TrackingLink[] = enrolledCreatorIds
          .map((cid) => prev.creators.find((c) => c.id === cid))
          .filter((c): c is Creator => Boolean(c))
          .map((creator) => {
            const code = generateLinkCode(creator.handle);
            return {
              id: `lnk_${Date.now()}_${code}`,
              campaignId: id,
              creatorId: creator.id,
              code,
              shortUrl: `https://agsk.me/r/${slug}/${code}`,
              destinationUrl: newCampaign.destinationUrl || `https://kinyapay.rw/${slug}`,
              clicks: 0,
              uniqueVisitors: 0,
              conversions: 0,
              revenue: 0,
              createdAt,
              lastClickedAt: createdAt,
              active: input.status === "active",
            };
          });

        const updatedCreators = prev.creators.map((c) =>
          enrolledCreatorIds.includes(c.id) && c.relationship === "available"
            ? { ...c, relationship: "active" as const }
            : c
        );

        const visibilityLabel =
          input.visibility === "public" ? "Public on agaseke.me" : "Invite-only";
        const event = buildActivity(
          prev,
          "campaigns",
          input.status === "active" ? "Campaign published" : "Draft created",
          newCampaign.title,
          `${visibilityLabel} ${input.type} campaign · $${input.budget.toLocaleString()} budget${
            autoLinks.length > 0 ? ` · ${autoLinks.length} unique links issued` : ""
          }.`
        );

        return {
          ...prev,
          campaigns: [newCampaign, ...prev.campaigns],
          trackingLinks: [...autoLinks, ...prev.trackingLinks],
          creators: updatedCreators,
          activityLog: [event, ...prev.activityLog],
        };
      });

      notify(
        input.status === "active"
          ? `Published "${newCampaign.title}".`
          : `Saved draft "${newCampaign.title}".`,
        "success"
      );
      return newCampaign;
    },
    [notify]
  );

  const updateCampaignStatus = useCallback(
    (campaignId: string, status: CampaignStatus) => {
      setState((prev) => {
        const campaign = prev.campaigns.find((c) => c.id === campaignId);
        if (!campaign) return prev;
        return {
          ...prev,
          campaigns: prev.campaigns.map((c) => (c.id === campaignId ? { ...c, status } : c)),
          trackingLinks: prev.trackingLinks.map((l) =>
            l.campaignId === campaignId ? { ...l, active: status === "active" } : l
          ),
          activityLog: [
            buildActivity(
              prev,
              "campaigns",
              `Campaign ${status}`,
              campaign.title,
              `Changed campaign status from ${campaign.status} to ${status}.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify(`Campaign marked as ${status}.`);
    },
    [notify]
  );

  const reviewSubmission = useCallback(
    (submissionId: string, decision: "approved" | "rejected", note?: string) => {
      setState((prev) => {
        const sub = prev.submissions.find((s) => s.id === submissionId);
        if (!sub || sub.status === decision) return prev;
        const creator = prev.creators.find((c) => c.id === sub.creatorId);
        const now = new Date().toISOString();
        const shouldCreditSpend = decision === "approved" && sub.status !== "approved";
        const shouldRevertSpend = decision === "rejected" && sub.status === "approved";

        const updatedCampaigns = prev.campaigns.map((c) => {
          if (c.id !== sub.campaignId) return c;
          const delta = shouldCreditSpend ? sub.payoutAmount : shouldRevertSpend ? -sub.payoutAmount : 0;
          return { ...c, spent: Math.max(0, c.spent + delta) };
        });

        const walletDelta = shouldCreditSpend
          ? -sub.payoutAmount
          : shouldRevertSpend
          ? sub.payoutAmount
          : 0;

        return {
          ...prev,
          submissions: prev.submissions.map((s) =>
            s.id === submissionId
              ? {
                  ...s,
                  status: decision,
                  reviewNote: note?.trim() || s.reviewNote,
                  reviewedAt: now,
                }
              : s
          ),
          campaigns: updatedCampaigns,
          billing: {
            ...prev.billing,
            walletBalance: Math.max(0, prev.billing.walletBalance + walletDelta),
          },
          activityLog: [
            buildActivity(
              prev,
              "submissions",
              decision === "approved" ? "Submission approved" : "Submission rejected",
              sub.title,
              decision === "approved"
                ? `Approved @${creator?.handle ?? "creator"} deliverable; queued $${sub.payoutAmount} payout.`
                : `Rejected @${creator?.handle ?? "creator"} deliverable${note?.trim() ? `: ${note.trim()}` : "."}`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify(
        decision === "approved" ? "Submission approved and payout queued." : "Submission rejected.",
        decision === "approved" ? "success" : "default"
      );
    },
    [notify]
  );

  const respondToApplication = useCallback(
    (applicationId: string, decision: "accepted" | "declined") => {
      setState((prev) => {
        const app = prev.applications.find((a) => a.id === applicationId);
        if (!app || app.status !== "pending") return prev;
        const creator = prev.creators.find((c) => c.id === app.creatorId);
        const campaign = prev.campaigns.find((c) => c.id === app.campaignId);
        if (!creator || !campaign) return prev;

        const existingLink = prev.trackingLinks.find(
          (l) => l.campaignId === campaign.id && l.creatorId === creator.id
        );
        const now = new Date().toISOString();
        const newLinks = [...prev.trackingLinks];
        let issuedUrl = existingLink?.shortUrl;

        if (decision === "accepted" && !existingLink) {
          const code = generateLinkCode(creator.handle);
          issuedUrl = `https://agsk.me/r/${campaign.slug}/${code}`;
          newLinks.unshift({
            id: `lnk_${Date.now()}_${code}`,
            campaignId: campaign.id,
            creatorId: creator.id,
            code,
            shortUrl: issuedUrl,
            destinationUrl: campaign.destinationUrl || `https://kinyapay.rw/${campaign.slug}`,
            clicks: 0,
            uniqueVisitors: 0,
            conversions: 0,
            revenue: 0,
            createdAt: now,
            lastClickedAt: now,
            active: campaign.status === "active",
          });
        }

        return {
          ...prev,
          applications: prev.applications.map((a) =>
            a.id === applicationId ? { ...a, status: decision } : a
          ),
          campaigns:
            decision === "accepted"
              ? prev.campaigns.map((c) =>
                  c.id === campaign.id && !c.enrolledCreatorIds.includes(creator.id)
                    ? { ...c, enrolledCreatorIds: [...c.enrolledCreatorIds, creator.id] }
                    : c
                )
              : prev.campaigns,
          creators:
            decision === "accepted"
              ? prev.creators.map((c) =>
                  c.id === creator.id ? { ...c, relationship: "active" } : c
                )
              : prev.creators,
          trackingLinks: newLinks,
          activityLog: [
            buildActivity(
              prev,
              "creators",
              decision === "accepted" ? "Application accepted" : "Application declined",
              `${creator.name} → ${campaign.title}`,
              decision === "accepted"
                ? `Enrolled @${creator.handle} and issued unique link ${issuedUrl?.replace("https://", "")}.`
                : `Declined application from @${creator.handle}.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify(
        decision === "accepted"
          ? "Creator accepted and unique tracking link generated."
          : "Application declined.",
        decision === "accepted" ? "success" : "default"
      );
    },
    [notify]
  );

  const generateTrackingLink = useCallback(
    (campaignId: string, creatorId: string): TrackingLink | null => {
      let created: TrackingLink | null = null;
      setState((prev) => {
        const campaign = prev.campaigns.find((c) => c.id === campaignId);
        const creator = prev.creators.find((c) => c.id === creatorId);
        if (!campaign || !creator) return prev;

        const existing = prev.trackingLinks.find(
          (l) => l.campaignId === campaignId && l.creatorId === creatorId
        );
        if (existing) {
          created = existing;
          return prev;
        }

        const code = generateLinkCode(creator.handle);
        const now = new Date().toISOString();
        const link: TrackingLink = {
          id: `lnk_${Date.now()}_${code}`,
          campaignId,
          creatorId,
          code,
          shortUrl: `https://agsk.me/r/${campaign.slug}/${code}`,
          destinationUrl: campaign.destinationUrl || `https://kinyapay.rw/${campaign.slug}`,
          clicks: 0,
          uniqueVisitors: 0,
          conversions: 0,
          revenue: 0,
          createdAt: now,
          lastClickedAt: now,
          active: true,
        };
        created = link;

        return {
          ...prev,
          trackingLinks: [link, ...prev.trackingLinks],
          campaigns: prev.campaigns.map((c) =>
            c.id === campaignId && !c.enrolledCreatorIds.includes(creatorId)
              ? { ...c, enrolledCreatorIds: [...c.enrolledCreatorIds, creatorId] }
              : c
          ),
          creators: prev.creators.map((c) =>
            c.id === creatorId && c.relationship === "available"
              ? { ...c, relationship: "active" }
              : c
          ),
          activityLog: [
            buildActivity(
              prev,
              "links",
              "Tracking link issued",
              link.shortUrl.replace("https://", ""),
              `Assigned unique attribution link to @${creator.handle} for ${campaign.title}.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Unique tracking link ready.", "success");
      return created;
    },
    [notify]
  );

  const toggleTrackingLink = useCallback(
    (linkId: string) => {
      setState((prev) => {
        const link = prev.trackingLinks.find((l) => l.id === linkId);
        if (!link) return prev;
        const nextActive = !link.active;
        return {
          ...prev,
          trackingLinks: prev.trackingLinks.map((l) =>
            l.id === linkId ? { ...l, active: nextActive } : l
          ),
          activityLog: [
            buildActivity(
              prev,
              "links",
              nextActive ? "Tracking link resumed" : "Tracking link paused",
              link.shortUrl.replace("https://", ""),
              `Link tracking set to ${nextActive ? "active" : "paused"}.`
            ),
            ...prev.activityLog,
          ],
        };
      });
    },
    []
  );

  const simulateLinkClick = useCallback((linkId: string, withConversion = false) => {
    setState((prev) => {
      const link = prev.trackingLinks.find((l) => l.id === linkId);
      if (!link || !link.active) return prev;
      const now = new Date().toISOString();
      const addedClicks = 12;
      const addedUnique = 10;
      const addedConv = withConversion ? 2 : 1;
      const addedRev = addedConv * 30;

      return {
        ...prev,
        trackingLinks: prev.trackingLinks.map((l) =>
          l.id === linkId
            ? {
                ...l,
                clicks: l.clicks + addedClicks,
                uniqueVisitors: l.uniqueVisitors + addedUnique,
                conversions: l.conversions + addedConv,
                revenue: l.revenue + addedRev,
                lastClickedAt: now,
              }
            : l
        ),
        campaigns: prev.campaigns.map((c) => {
          if (c.id !== link.campaignId) return c;
          const nextSeries = c.series.map((pt, idx) =>
            idx === c.series.length - 1
              ? {
                  ...pt,
                  clicks: pt.clicks + addedClicks,
                  conversions: pt.conversions + addedConv,
                }
              : pt
          );
          const extraSpend =
            c.payoutModel === "per_click"
              ? Math.round(addedClicks * c.payoutRate)
              : c.payoutModel === "per_conversion"
              ? Math.round(addedConv * c.payoutRate)
              : 0;
          return { ...c, spent: c.spent + extraSpend, series: nextSeries };
        }),
        creators: prev.creators.map((cr) =>
          cr.id === link.creatorId
            ? { ...cr, totalClicksGenerated: cr.totalClicksGenerated + addedClicks }
            : cr
        ),
      };
    });
    notify("Recorded +12 attributed clicks on tracking link.");
  }, [notify]);

  const inviteCreatorToCampaign = useCallback(
    (creatorId: string, campaignId: string) => {
      setState((prev) => {
        const creator = prev.creators.find((c) => c.id === creatorId);
        const campaign = prev.campaigns.find((c) => c.id === campaignId);
        if (!creator || !campaign) return prev;

        const hasLink = prev.trackingLinks.some(
          (l) => l.campaignId === campaignId && l.creatorId === creatorId
        );
        const newLinks = [...prev.trackingLinks];
        if (!hasLink) {
          const code = generateLinkCode(creator.handle);
          const now = new Date().toISOString();
          newLinks.unshift({
            id: `lnk_${Date.now()}_${code}`,
            campaignId,
            creatorId,
            code,
            shortUrl: `https://agsk.me/r/${campaign.slug}/${code}`,
            destinationUrl: campaign.destinationUrl || `https://kinyapay.rw/${campaign.slug}`,
            clicks: 0,
            uniqueVisitors: 0,
            conversions: 0,
            revenue: 0,
            createdAt: now,
            lastClickedAt: now,
            active: campaign.status === "active",
          });
        }

        return {
          ...prev,
          creators: prev.creators.map((c) =>
            c.id === creatorId
              ? {
                  ...c,
                  relationship: c.relationship === "active" ? "active" : "invited",
                  invitedToCampaignId: campaignId,
                }
              : c
          ),
          campaigns: prev.campaigns.map((c) =>
            c.id === campaignId && !c.enrolledCreatorIds.includes(creatorId)
              ? { ...c, enrolledCreatorIds: [...c.enrolledCreatorIds, creatorId] }
              : c
          ),
          trackingLinks: newLinks,
          activityLog: [
            buildActivity(
              prev,
              "creators",
              "Creator invited",
              `${creator.name} → ${campaign.title}`,
              `Sent campaign invite via agaseke.me to @${creator.handle} and pre-issued unique tracking link.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Invite sent to creator on agaseke.me.", "success");
    },
    [notify]
  );

  const inviteExternalCreator = useCallback(
    (input: {
      name: string;
      handle: string;
      email: string;
      platform: Creator["primaryPlatform"];
      niche: string;
      campaignId?: string;
    }): Creator => {
      const cleanHandle = input.handle.replace(/^@/, "").trim().toLowerCase() || "creator";
      const words = input.name.trim().split(/\s+/);
      const initials = ((words[0]?.[0] || "C") + (words[1]?.[0] || words[0]?.[1] || "")).toUpperCase();
      const inviteCode = `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

      const newCreator: Creator = {
        id: `cr_${Date.now()}`,
        name: input.name.trim(),
        handle: cleanHandle,
        email: input.email.trim(),
        initials,
        niche: input.niche.trim() || "General",
        location: "External Partner",
        verified: false,
        externalInvite: true,
        primaryPlatform: input.platform,
        followers: 0,
        avgViews: 0,
        engagementRate: 0,
        completedCampaigns: 0,
        totalClicksGenerated: 0,
        relationship: "invited",
        audienceTopCities: ["Pending agaseke.me verification"],
        audienceAgeSplit: "Pending",
        rateRange: "Custom",
        invitedToCampaignId: input.campaignId || undefined,
        inviteCode,
      };

      setState((prev) => {
        const campaign = input.campaignId
          ? prev.campaigns.find((c) => c.id === input.campaignId)
          : undefined;
        return {
          ...prev,
          creators: [newCreator, ...prev.creators],
          activityLog: [
            buildActivity(
              prev,
              "creators",
              "External invite sent",
              `${newCreator.name} (@${newCreator.handle})`,
              `Invited existing partner via ${newCreator.email} (code ${inviteCode})${
                campaign ? ` for ${campaign.title}` : ""
              }.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify(`Invite sent to ${newCreator.name}.`, "success");
      return newCreator;
    },
    [notify]
  );

  const switchPlan = useCallback(
    (planId: PlanId, cycle: BillingCycle) => {
      setState((prev) => {
        const plan = PLANS.find((p) => p.id === planId);
        if (!plan) return prev;
        const unitPrice = cycle === "annual" ? plan.annualMonthlyPrice * 12 : plan.monthlyPrice;
        const invoiceId = `INV-2026-${Math.floor(150 + Math.random() * 840)}`;
        const defaultMethod = prev.billing.paymentMethods.find((m) => m.isDefault);
        return {
          ...prev,
          billing: {
            ...prev.billing,
            planId,
            cycle,
            invoices: [
              {
                id: invoiceId,
                date: new Date().toISOString(),
                description: `${plan.name} Plan — ${cycle === "annual" ? "Annual" : "Monthly"} Subscription`,
                amount: unitPrice,
                status: "paid",
                method: defaultMethod
                  ? `${defaultMethod.brand} •••• ${defaultMethod.last4}`
                  : "Visa •••• 4821",
              },
              ...prev.billing.invoices,
            ],
          },
          activityLog: [
            buildActivity(
              prev,
              "billing",
              "Subscription updated",
              `${plan.name} (${cycle})`,
              `Switched subscription plan to ${plan.name} billed ${cycle} ($${unitPrice.toLocaleString()}).`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Subscription plan updated.", "success");
    },
    [notify]
  );

  const topUpWallet = useCallback(
    (amount: number, paymentMethodId: string) => {
      if (amount <= 0) return;
      setState((prev) => {
        const method =
          prev.billing.paymentMethods.find((m) => m.id === paymentMethodId) ||
          prev.billing.paymentMethods[0];
        const invoiceId = `INV-2026-${Math.floor(150 + Math.random() * 840)}`;
        return {
          ...prev,
          billing: {
            ...prev.billing,
            walletBalance: prev.billing.walletBalance + amount,
            invoices: [
              {
                id: invoiceId,
                date: new Date().toISOString(),
                description: "Creator Payout Wallet Top-Up",
                amount,
                status: "paid",
                method: method ? `${method.brand} •••• ${method.last4}` : "Card",
              },
              ...prev.billing.invoices,
            ],
          },
          activityLog: [
            buildActivity(
              prev,
              "billing",
              "Wallet topped up",
              invoiceId,
              `Added $${amount.toLocaleString()} via ${method?.brand ?? "Card"} •••• ${method?.last4 ?? "0000"}.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify(`Added $${amount.toLocaleString()} to payout wallet.`, "success");
    },
    [notify]
  );

  const addPaymentMethod = useCallback(
    (input: {
      kind: "card" | "momo";
      label: string;
      brand: string;
      last4: string;
      expiry?: string;
    }) => {
      setState((prev) => {
        const method: PaymentMethod = {
          id: `pm_${Date.now()}`,
          kind: input.kind,
          label: input.label.trim(),
          brand: input.brand,
          last4: input.last4.slice(-4),
          expiry: input.expiry,
          isDefault: prev.billing.paymentMethods.length === 0,
        };
        return {
          ...prev,
          billing: {
            ...prev.billing,
            paymentMethods: [...prev.billing.paymentMethods, method],
          },
          activityLog: [
            buildActivity(
              prev,
              "billing",
              "Payment method added",
              `${method.brand} •••• ${method.last4}`,
              `Added ${method.label} to brand billing settings.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Payment method saved.", "success");
    },
    [notify]
  );

  const setDefaultPaymentMethod = useCallback(
    (methodId: string) => {
      setState((prev) => {
        const method = prev.billing.paymentMethods.find((m) => m.id === methodId);
        if (!method) return prev;
        return {
          ...prev,
          billing: {
            ...prev.billing,
            paymentMethods: prev.billing.paymentMethods.map((m) => ({
              ...m,
              isDefault: m.id === methodId,
            })),
          },
          activityLog: [
            buildActivity(
              prev,
              "billing",
              "Default payment changed",
              `${method.brand} •••• ${method.last4}`,
              `Set ${method.label} as default billing method.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Default payment method updated.");
    },
    [notify]
  );

  const removePaymentMethod = useCallback(
    (methodId: string) => {
      setState((prev) => {
        const method = prev.billing.paymentMethods.find((m) => m.id === methodId);
        if (!method || prev.billing.paymentMethods.length <= 1) return prev;
        const remaining = prev.billing.paymentMethods.filter((m) => m.id !== methodId);
        if (method.isDefault && remaining[0]) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        return {
          ...prev,
          billing: {
            ...prev.billing,
            paymentMethods: remaining,
          },
          activityLog: [
            buildActivity(
              prev,
              "billing",
              "Payment method removed",
              `${method.brand} •••• ${method.last4}`,
              `Removed ${method.label} from brand billing.`
            ),
            ...prev.activityLog,
          ],
        };
      });
      notify("Payment method removed.");
    },
    [notify]
  );

  const updateBillingDetails = useCallback(
    (input: { companyName: string; taxId: string; billingAddress: string; email: string }) => {
      setState((prev) => ({
        ...prev,
        account: {
          ...prev.account,
          companyName: input.companyName.trim(),
          taxId: input.taxId.trim(),
          billingAddress: input.billingAddress.trim(),
          email: input.email.trim(),
        },
        activityLog: [
          buildActivity(
            prev,
            "account",
            "Billing profile updated",
            input.companyName.trim(),
            `Updated invoice recipient email and tax ID (${input.taxId.trim()}).`
          ),
          ...prev.activityLog,
        ],
      }));
      notify("Billing details saved.", "success");
    },
    [notify]
  );

  return (
    <AppContext.Provider
      value={{
        state,
        toasts,
        notify,
        dismissToast,
        signInBrand,
        enterDemoWorkspace,
        signOutBrand,
        resetDemoData,
        createCampaign,
        updateCampaignStatus,
        reviewSubmission,
        respondToApplication,
        generateTrackingLink,
        toggleTrackingLink,
        simulateLinkClick,
        inviteCreatorToCampaign,
        inviteExternalCreator,
        switchPlan,
        topUpWallet,
        addPaymentMethod,
        setDefaultPaymentMethod,
        removePaymentMethod,
        updateBillingDetails,
        logCustomActivity,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
