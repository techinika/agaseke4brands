import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type {
  ActivityCategory,
  ActivityEvent,
  AppState,
  BillingCycle,
  Campaign,
  CampaignApplication,
  CampaignStatus,
  CampaignType,
  CampaignVisibility,
  Creator,
  Invoice,
  PaymentMethod,
  PlanId,
  Submission,
  TrackingLink,
} from "../types";
import { INITIAL_STATE, PLANS } from "../lib/seed";
import { generateLinkCode, slugify } from "../lib/format";
import { auth, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { sendEmailViaWorker, syncTrackingLinkToEdge } from "../lib/edgeClient";
import {
  DEFAULT_BRAND_COLOR,
  formatBrandSenderEmail,
  isSafeLogoUrl,
  normalizeHexColor,
  sanitizeBrandUsername,
  sanitizeCompanyDisplayName,
} from "../lib/brandKit";
import { buildBrandedEmail } from "../lib/emailTemplates";

const STORAGE_KEY = "agaseke_brands_workspace_v1";

interface ToastMessage {
  id: string;
  text: string;
  tone?: "default" | "success" | "error";
}

interface PendingSignupMeta {
  companyName: string;
  contactName: string;
  username?: string;
  primaryColor?: string;
  industry: string;
  planId?: PlanId;
}

interface AppContextValue {
  state: AppState;
  authReady: boolean;
  firebaseCreatorsCount: number;
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: (id: string) => void;
  signUpWithWorkEmail: (params: {
    companyName: string;
    contactName: string;
    username?: string;
    primaryColor?: string;
    email: string;
    password: string;
    industry: string;
    planId?: PlanId;
  }) => Promise<void>;
  signInWithWorkEmail: (params: { email: string; password: string }) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  enterDemoWorkspace: () => void;
  signOutBrand: () => Promise<void>;
  resetDemoData: () => void;
  syncSampleCreatorsToFirestore: () => Promise<void>;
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
    assetUrls?: string[];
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
  }) => Promise<Creator>;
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
  updateBrandKit: (input: {
    companyName: string;
    username: string;
    logoUrl?: string;
    primaryColor: string;
    secondaryColor?: string;
    tagline?: string;
    replyToEmail?: string;
  }) => void;
  sendBrandedTestEmail: (
    toEmail: string,
    templateKind: "invite" | "approval" | "accepted"
  ) => Promise<{ fromEmail: string; messageId: string; queuedLocalPreview?: boolean }>;
  logCustomActivity: (category: ActivityCategory, action: string, target: string, detail: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === "string" && val.length > 0) return val;
  return new Date().toISOString();
}

function loadDemoState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.campaigns) || !parsed.billing) {
      return INITIAL_STATE;
    }
    const acct = parsed.account || INITIAL_STATE.account;
    const safeUsername = sanitizeBrandUsername(
      acct.username || acct.companyName || INITIAL_STATE.account.username
    );
    return {
      ...parsed,
      account: {
        ...INITIAL_STATE.account,
        ...acct,
        username: safeUsername,
        primaryColor: normalizeHexColor(acct.primaryColor, DEFAULT_BRAND_COLOR),
        secondaryColor: normalizeHexColor(acct.secondaryColor, "#0A0A0A"),
        logoUrl: acct.logoUrl && isSafeLogoUrl(acct.logoUrl) ? acct.logoUrl : undefined,
        replyToEmail: acct.replyToEmail || acct.email || INITIAL_STATE.account.replyToEmail,
        authMode: "demo",
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadDemoState());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseCreatorsCount, setFirebaseCreatorsCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pendingSignupRef = useRef<PendingSignupMeta | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage["tone"] = "default") => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Persist local demo state only when in demo mode
  useEffect(() => {
    if (state.account.authMode === "demo") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [state]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        return;
      }
      if (!user.emailVerified) {
        const meta = pendingSignupRef.current;
        setState((prev) => ({
          ...prev,
          account: {
            ...prev.account,
            id: user.uid,
            firebaseUid: user.uid,
            email: user.email || prev.account.email,
            companyName: meta?.companyName || prev.account.companyName,
            username: meta?.username ? sanitizeBrandUsername(meta.username) : prev.account.username,
            primaryColor: meta?.primaryColor
              ? normalizeHexColor(meta.primaryColor)
              : prev.account.primaryColor,
            contactName: meta?.contactName || user.displayName || prev.account.contactName,
            industry: meta?.industry || prev.account.industry,
            authenticated: true,
            authMode: "firebase_unverified",
          },
        }));
      }
    });
    return unsub;
  }, []);

  // Bootstrap Brand Workspace & attach scoped Firestore onSnapshot listeners once verified
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    const uid = firebaseUser.uid;
    const unsubscribers: Array<() => void> = [];
    let cancelled = false;

    async function initWorkspaceAndListeners() {
      const brandRef = doc(db, "brands", uid);
      const privateRef = doc(db, "brands", uid, "private", "profile");

      try {
        const snap = await getDoc(brandRef);
        if (!snap.exists()) {
          const meta = pendingSignupRef.current;
          const email = firebaseUser?.email || "brand@company.com";
          const domain = email.split("@")[1] || "company.com";
          const companyName = meta?.companyName || domain.split(".")[0].toUpperCase();
          const username = sanitizeBrandUsername(meta?.username || companyName || domain.split(".")[0]);
          const primaryColor = normalizeHexColor(meta?.primaryColor, DEFAULT_BRAND_COLOR);
          const contactName = meta?.contactName || firebaseUser?.displayName || "Brand Admin";
          const industry = meta?.industry || "Consumer & Retail";
          const planId: PlanId = meta?.planId || "growth";

          await setDoc(brandRef, {
            ownerUid: uid,
            companyName: companyName.slice(0, 120),
            username,
            primaryColor,
            secondaryColor: "#0A0A0A",
            replyToEmail: email.slice(0, 160),
            domain: domain.slice(0, 120),
            industry: industry.slice(0, 80),
            location: "Kigali, Rwanda",
            planId,
            billingCycle: "monthly",
            renewalDate: "2027-01-01",
            walletBalance: 0,
            escrowedBalance: 0,
            seatsUsed: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(privateRef, {
            ownerUid: uid,
            contactName: contactName.slice(0, 100),
            email: email.slice(0, 160),
            taxId: "",
            billingAddress: "",
            updatedAt: serverTimestamp(),
          });

          const actId = `act_${Date.now()}`;
          await setDoc(doc(db, "brands", uid, "activityLog", actId), {
            ownerUid: uid,
            actor: contactName.slice(0, 100),
            actorRole: "Admin",
            category: "account",
            action: "Brand workspace created",
            target: companyName.slice(0, 160),
            detail: `${email} verified work email on brands.agaseke.me.`,
            ipAddress: "Web Session",
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `brands/${uid}`);
      }

      if (cancelled) return;

      // Reset workspace collections to live Firestore streams
      setState((prev) => ({
        ...prev,
        account: {
          ...prev.account,
          id: uid,
          firebaseUid: uid,
          email: firebaseUser?.email || prev.account.email,
          authenticated: true,
          authMode: "firebase_verified",
        },
        campaigns: [],
        submissions: [],
        trackingLinks: [],
        applications: [],
        billing: {
          ...prev.billing,
          paymentMethods: [],
          invoices: [],
        },
        activityLog: [],
      }));

      // 1. Brand root doc
      unsubscribers.push(
        onSnapshot(
          brandRef,
          (docSnap) => {
            if (!docSnap.exists()) return;
            const d = docSnap.data();
            setState((prev) => {
              const companyName = String(d.companyName || prev.account.companyName);
              return {
              ...prev,
              account: {
                ...prev.account,
                id: uid,
                firebaseUid: uid,
                companyName,
                username: sanitizeBrandUsername(String(d.username || companyName || prev.account.username)),
                logoUrl: d.logoUrl && isSafeLogoUrl(String(d.logoUrl)) ? String(d.logoUrl) : undefined,
                primaryColor: normalizeHexColor(d.primaryColor ? String(d.primaryColor) : undefined, DEFAULT_BRAND_COLOR),
                secondaryColor: normalizeHexColor(d.secondaryColor ? String(d.secondaryColor) : undefined, "#0A0A0A"),
                tagline: d.tagline ? String(d.tagline) : undefined,
                replyToEmail: d.replyToEmail ? String(d.replyToEmail) : prev.account.email,
                domain: String(d.domain || prev.account.domain),
                industry: String(d.industry || prev.account.industry),
                location: String(d.location || prev.account.location),
                authenticated: true,
                authMode: "firebase_verified",
              },
              billing: {
                ...prev.billing,
                planId: (d.planId as PlanId) || "growth",
                cycle: (d.billingCycle as BillingCycle) || "monthly",
                renewalDate: String(d.renewalDate || "2027-01-01"),
                walletBalance: Number(d.walletBalance ?? 0),
                escrowedBalance: Number(d.escrowedBalance ?? 0),
                seatsUsed: Number(d.seatsUsed ?? 1),
              },
            };
            });
          },
          (err) => handleFirestoreError(err, OperationType.GET, `brands/${uid}`)
        )
      );

      // 2. Private PII profile
      unsubscribers.push(
        onSnapshot(
          privateRef,
          (docSnap) => {
            if (!docSnap.exists()) return;
            const d = docSnap.data();
            setState((prev) => ({
              ...prev,
              account: {
                ...prev.account,
                contactName: String(d.contactName || prev.account.contactName),
                email: String(d.email || prev.account.email),
                taxId: String(d.taxId || ""),
                billingAddress: String(d.billingAddress || ""),
              },
            }));
          },
          (err) => handleFirestoreError(err, OperationType.GET, `brands/${uid}/private/profile`)
        )
      );

      // 3. Shared Verified Creators collection (read from existing agaseke.me creators database)
      const creatorsQ = query(collection(db, "creators"), where("verified", "==", true));
      unsubscribers.push(
        onSnapshot(
          creatorsQ,
          (snap) => {
            setFirebaseCreatorsCount(snap.size);
            const list: Creator[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name || "Creator"),
                handle: String(data.handle || d.id),
                email: "",
                avatar: data.avatar ? String(data.avatar) : undefined,
                initials: String(data.initials || "CR"),
                niche: String(data.niche || "General"),
                location: String(data.location || "Rwanda"),
                verified: Boolean(data.verified),
                authProvider: "google.com",
                primaryPlatform: (data.primaryPlatform as Creator["primaryPlatform"]) || "Instagram",
                followers: Number(data.followers ?? 0),
                avgViews: Number(data.avgViews ?? 0),
                engagementRate: Number(data.engagementRate ?? 0),
                completedCampaigns: Number(data.completedCampaigns ?? 0),
                totalClicksGenerated: Number(data.totalClicksGenerated ?? 0),
                relationship: "available",
                audienceTopCities: Array.isArray(data.audienceTopCities)
                  ? data.audienceTopCities.map(String)
                  : [],
                audienceAgeSplit: String(data.audienceAgeSplit || "18–34"),
                rateRange: String(data.rateRange || "Custom"),
              };
            });
            setState((prev) => {
              const invitedList = prev.creators.filter((c) => c.externalInvite);
              return {
                ...prev,
                creators: [...invitedList, ...list],
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, "creators")
        )
      );

      // 4. Brand Campaigns
      const campaignsQ = query(
        collection(db, "brands", uid, "campaigns"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          campaignsQ,
          (snap) => {
            const items: Campaign[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                slug: String(data.slug || d.id),
                title: String(data.title || ""),
                type: (data.type as CampaignType) || "video",
                status: (data.status as CampaignStatus) || "draft",
                visibility: (data.visibility as CampaignVisibility) || "public",
                objective: (data.objective as Campaign["objective"]) || "Conversions",
                budget: Number(data.budget ?? 0),
                spent: Number(data.spent ?? 0),
                payoutModel: (data.payoutModel as Campaign["payoutModel"]) || "per_deliverable",
                payoutRate: Number(data.payoutRate ?? 0),
                destinationUrl: data.destinationUrl ? String(data.destinationUrl) : undefined,
                brief: String(data.brief || ""),
                deliverables: Array.isArray(data.deliverables) ? data.deliverables.map(String) : [],
                assetUrls: Array.isArray(data.assetUrls) ? data.assetUrls.map(String) : [],
                startDate: String(data.startDate || ""),
                endDate: String(data.endDate || ""),
                coverImage: data.coverImage ? String(data.coverImage) : undefined,
                createdAt: tsToIso(data.createdAt),
                enrolledCreatorIds: Array.isArray(data.enrolledCreatorIds)
                  ? data.enrolledCreatorIds.map(String)
                  : [],
                series: [
                  { date: "Nov 14", views: 0, clicks: 0, conversions: 0, spend: 0 },
                  { date: "Nov 18", views: 0, clicks: 0, conversions: 0, spend: 0 },
                  { date: "Nov 22", views: 0, clicks: 0, conversions: 0, spend: 0 },
                  { date: "Nov 26", views: 0, clicks: 0, conversions: 0, spend: 0 },
                  { date: "Nov 30", views: 0, clicks: 0, conversions: 0, spend: 0 },
                  { date: "Dec 04", views: 0, clicks: 0, conversions: 0, spend: Number(data.spent ?? 0) },
                ],
              };
            });
            items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setState((prev) => ({ ...prev, campaigns: items }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/campaigns`)
        )
      );

      // 5. Submissions
      const subsQ = query(
        collection(db, "brands", uid, "submissions"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          subsQ,
          (snap) => {
            const items: Submission[] = snap.docs.map((d) => {
              const data = d.data();
              const m = (data.metrics || {}) as Record<string, number>;
              return {
                id: d.id,
                campaignId: String(data.campaignId || ""),
                creatorId: String(data.creatorId || ""),
                type: (data.type as CampaignType) || "video",
                platform: (data.platform as Submission["platform"]) || "Instagram",
                title: String(data.title || ""),
                postUrl: String(data.postUrl || ""),
                thumbnail: data.thumbnail ? String(data.thumbnail) : undefined,
                mediaUrl: data.mediaUrl ? String(data.mediaUrl) : undefined,
                r2Key: data.r2Key ? String(data.r2Key) : undefined,
                caption: String(data.caption || ""),
                submittedAt: tsToIso(data.submittedAt),
                status: (data.status as Submission["status"]) || "pending",
                reviewNote: data.reviewNote ? String(data.reviewNote) : undefined,
                reviewedAt: data.reviewedAt ? tsToIso(data.reviewedAt) : undefined,
                payoutAmount: Number(data.payoutAmount ?? 0),
                metrics: {
                  views: Number(m.views ?? 0),
                  likes: Number(m.likes ?? 0),
                  comments: Number(m.comments ?? 0),
                  shares: Number(m.shares ?? 0),
                  clicks: Number(m.clicks ?? 0),
                  conversions: Number(m.conversions ?? 0),
                },
              };
            });
            setState((prev) => ({ ...prev, submissions: items }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/submissions`)
        )
      );

      // 6. Tracking Links
      const linksQ = query(
        collection(db, "brands", uid, "trackingLinks"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          linksQ,
          (snap) => {
            const items: TrackingLink[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                campaignId: String(data.campaignId || ""),
                creatorId: String(data.creatorId || ""),
                code: String(data.code || ""),
                shortUrl: String(data.shortUrl || ""),
                destinationUrl: String(data.destinationUrl || ""),
                clicks: Number(data.clicks ?? 0),
                uniqueVisitors: Number(data.uniqueVisitors ?? 0),
                conversions: Number(data.conversions ?? 0),
                revenue: Number(data.revenue ?? 0),
                createdAt: tsToIso(data.createdAt),
                lastClickedAt: tsToIso(data.lastClickedAt || data.createdAt),
                active: data.active !== false,
              };
            });
            items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setState((prev) => ({ ...prev, trackingLinks: items }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/trackingLinks`)
        )
      );

      // 7. Applications
      const appsQ = query(
        collection(db, "brands", uid, "applications"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          appsQ,
          (snap) => {
            const items: CampaignApplication[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                campaignId: String(data.campaignId || ""),
                creatorId: String(data.creatorId || ""),
                pitch: String(data.pitch || ""),
                proposedRate: Number(data.proposedRate ?? 0),
                appliedAt: tsToIso(data.appliedAt),
                status: (data.status as CampaignApplication["status"]) || "pending",
              };
            });
            setState((prev) => ({ ...prev, applications: items }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/applications`)
        )
      );

      // 8. External Invites
      const invitesQ = query(
        collection(db, "brands", uid, "invites"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          invitesQ,
          (snap) => {
            const invites: Creator[] = snap.docs.map((d) => {
              const data = d.data();
              const name = String(data.name || "Creator");
              const words = name.split(/\s+/);
              const initials = ((words[0]?.[0] || "C") + (words[1]?.[0] || words[0]?.[1] || "")).toUpperCase();
              return {
                id: d.id,
                name,
                handle: String(data.handle || "creator"),
                email: String(data.email || ""),
                initials,
                niche: String(data.niche || "General"),
                location: "External Partner",
                verified: false,
                externalInvite: true,
                primaryPlatform: (data.platform as Creator["primaryPlatform"]) || "Instagram",
                followers: 0,
                avgViews: 0,
                engagementRate: 0,
                completedCampaigns: 0,
                totalClicksGenerated: 0,
                relationship: "invited",
                audienceTopCities: ["Pending agaseke.me verification"],
                audienceAgeSplit: "Pending",
                rateRange: "Custom",
                invitedToCampaignId: data.campaignId ? String(data.campaignId) : undefined,
                inviteCode: String(data.inviteCode || ""),
                sesMessageId: data.sesMessageId ? String(data.sesMessageId) : undefined,
              };
            });
            setState((prev) => ({
              ...prev,
              creators: [...invites, ...prev.creators.filter((c) => !c.externalInvite)],
            }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/invites`)
        )
      );

      // 9. Payment Methods
      const pmQ = query(
        collection(db, "brands", uid, "paymentMethods"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          pmQ,
          (snap) => {
            const pms: PaymentMethod[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                kind: (data.kind as PaymentMethod["kind"]) || "card",
                label: String(data.label || "Card"),
                brand: String(data.brand || "Visa"),
                last4: String(data.last4 || "0000"),
                expiry: data.expiry ? String(data.expiry) : undefined,
                isDefault: Boolean(data.isDefault),
              };
            });
            setState((prev) => ({
              ...prev,
              billing: { ...prev.billing, paymentMethods: pms },
            }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/paymentMethods`)
        )
      );

      // 10. Invoices
      const invQ = query(
        collection(db, "brands", uid, "invoices"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          invQ,
          (snap) => {
            const invs: Invoice[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                date: tsToIso(data.date),
                description: String(data.description || ""),
                amount: Number(data.amount ?? 0),
                status: (data.status as Invoice["status"]) || "paid",
                method: String(data.method || "Card"),
              };
            });
            invs.sort((a, b) => b.date.localeCompare(a.date));
            setState((prev) => ({
              ...prev,
              billing: { ...prev.billing, invoices: invs },
            }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/invoices`)
        )
      );

      // 11. Activity Log
      const actQ = query(
        collection(db, "brands", uid, "activityLog"),
        where("ownerUid", "==", uid)
      );
      unsubscribers.push(
        onSnapshot(
          actQ,
          (snap) => {
            const events: ActivityEvent[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                timestamp: tsToIso(data.createdAt),
                actor: String(data.actor || "User"),
                actorRole: String(data.actorRole || "Admin"),
                category: (data.category as ActivityCategory) || "account",
                action: String(data.action || ""),
                target: String(data.target || ""),
                detail: String(data.detail || ""),
                ipAddress: String(data.ipAddress || "Web"),
              };
            });
            events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            setState((prev) => ({ ...prev, activityLog: events }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `brands/${uid}/activityLog`)
        )
      );
    }

    void initWorkspaceAndListeners();

    return () => {
      cancelled = true;
      unsubscribers.forEach((fn) => fn());
    };
  }, [firebaseUser]);

  const isFirebaseLive = Boolean(firebaseUser && firebaseUser.emailVerified);

  const writeActivity = useCallback(
    (
      currentAccount: AppState["account"],
      category: ActivityCategory,
      action: string,
      target: string,
      detail: string
    ) => {
      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        void setDoc(doc(db, "brands", uid, "activityLog", id), {
          ownerUid: uid,
          actor: (currentAccount.contactName || "Admin").slice(0, 100),
          actorRole: "Admin",
          category,
          action: action.slice(0, 100),
          target: target.slice(0, 160),
          detail: detail.slice(0, 500),
          ipAddress: "Web Session",
          createdAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `brands/${uid}/activityLog/${id}`));
        return;
      }

      const evt: ActivityEvent = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toISOString(),
        actor: currentAccount.contactName,
        actorRole: "Admin",
        category,
        action,
        target,
        detail,
        ipAddress: "197.243.44.109",
      };
      setState((prev) => ({ ...prev, activityLog: [evt, ...prev.activityLog] }));
    },
    [isFirebaseLive, firebaseUser]
  );

  const logCustomActivity = useCallback(
    (category: ActivityCategory, action: string, target: string, detail: string) => {
      writeActivity(state.account, category, action, target, detail);
    },
    [state.account, writeActivity]
  );

  const signUpWithWorkEmail = useCallback(
    async (params: {
      companyName: string;
      contactName: string;
      username?: string;
      primaryColor?: string;
      email: string;
      password: string;
      industry: string;
      planId?: PlanId;
    }) => {
      const safeUsername = sanitizeBrandUsername(params.username || params.companyName);
      const safeColor = normalizeHexColor(params.primaryColor, DEFAULT_BRAND_COLOR);
      pendingSignupRef.current = {
        companyName: params.companyName,
        contactName: params.contactName,
        username: safeUsername,
        primaryColor: safeColor,
        industry: params.industry,
        planId: params.planId,
      };
      const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
      if (params.contactName) {
        await updateProfile(cred.user, { displayName: params.contactName });
      }
      await sendEmailVerification(cred.user);

      // Dispatch platform verification welcome email (platform-originated)
      void sendEmailViaWorker({
        toEmail: params.email,
        subject: `Verify your work email for ${params.companyName} on Agaseke for Brands`,
        textBody: `Welcome to Agaseke for Brands (brands.agaseke.me). Your brand sender address is reserved as ${formatBrandSenderEmail(safeUsername)}. Please verify your email address using the link sent to ${params.email} to activate your workspace.`,
        category: "onboarding",
      }).catch(() => {});

      notify("Account created. Check your work inbox to verify your email.", "success");
    },
    [notify]
  );

  const signInWithWorkEmail = useCallback(
    async (params: { email: string; password: string }) => {
      const cred = await signInWithEmailAndPassword(auth, params.email, params.password);
      if (!cred.user.emailVerified) {
        notify("Signed in. Please verify your work email to unlock Firestore writes.");
      } else {
        notify("Signed in to brand workspace.", "success");
      }
    },
    [notify]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    notify("Verification link re-sent to your work email.", "success");
  }, [notify]);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const verified = auth.currentUser.emailVerified;
    if (verified) {
      setFirebaseUser({ ...auth.currentUser } as User);
      notify("Work email verified. Workspace is live.", "success");
    } else {
      notify("Email not verified yet. Open the link sent to your inbox.", "error");
    }
    return verified;
  }, [notify]);

  const enterDemoWorkspace = useCallback(() => {
    if (firebaseUser) return;
    setState((prev) => ({
      ...prev,
      account: { ...prev.account, authenticated: true, authMode: "demo" },
    }));
  }, [firebaseUser]);

  const signOutBrand = useCallback(async () => {
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setFirebaseUser(null);
    setState(loadDemoState());
    notify("Signed out.");
  }, [notify]);

  const resetDemoData = useCallback(() => {
    if (isFirebaseLive) {
      notify("Sample data reset applies only to demo mode.");
      return;
    }
    localStorage.removeItem(STORAGE_KEY);
    setState({
      ...INITIAL_STATE,
      account: { ...INITIAL_STATE.account, authenticated: true, authMode: "demo" },
    });
    notify("Workspace reset to sample data.");
  }, [isFirebaseLive, notify]);

  const syncSampleCreatorsToFirestore = useCallback(async () => {
    if (!isFirebaseLive || !firebaseUser) {
      notify("Sign in with a verified admin account first.", "error");
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const cr of INITIAL_STATE.creators.filter((c) => c.verified)) {
        batch.set(doc(db, "creators", cr.id), {
          name: cr.name.slice(0, 100),
          handle: cr.handle.slice(0, 60),
          ...(cr.avatar ? { avatar: cr.avatar } : {}),
          initials: cr.initials.slice(0, 4),
          niche: cr.niche.slice(0, 80),
          location: cr.location.slice(0, 80),
          verified: true,
          authProvider: "google.com",
          primaryPlatform: cr.primaryPlatform,
          followers: cr.followers,
          avgViews: cr.avgViews,
          engagementRate: cr.engagementRate,
          completedCampaigns: cr.completedCampaigns,
          totalClicksGenerated: cr.totalClicksGenerated,
          audienceAgeSplit: cr.audienceAgeSplit,
          audienceTopCities: cr.audienceTopCities,
          rateRange: cr.rateRange,
        });
      }
      await batch.commit();
      notify("Synced verified creators to Firestore.", "success");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "creators");
    }
  }, [isFirebaseLive, firebaseUser, notify]);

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
      assetUrls?: string[];
      startDate: string;
      endDate: string;
      status: "active" | "draft";
      initialCreatorIds?: string[];
    }): Campaign => {
      const slug = slugify(input.title);
      const id = `cmp_${Date.now()}`;
      const createdAt = new Date().toISOString();
      const enrolledCreatorIds = input.initialCreatorIds ?? [];
      const fallbackHost = state.account.domain?.trim() || "brands.agaseke.me";
      const destUrl = input.destinationUrl?.trim() || `https://${fallbackHost}/${slug}`;
      const deliverables = input.deliverables.filter((d) => d.trim().length > 0).slice(0, 20);
      const assetUrls = (input.assetUrls ?? []).slice(0, 20);

      const newCampaign: Campaign = {
        id,
        slug,
        title: input.title.trim().slice(0, 140),
        type: input.type,
        status: input.status,
        visibility: input.visibility,
        objective: input.objective,
        budget: input.budget,
        spent: 0,
        payoutModel: input.payoutModel,
        payoutRate: input.payoutRate,
        destinationUrl: destUrl,
        brief: input.brief.trim().slice(0, 2000),
        deliverables,
        assetUrls,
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

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await setDoc(doc(db, "brands", uid, "campaigns", id), {
              brandId: uid,
              ownerUid: uid,
              slug,
              title: newCampaign.title,
              type: newCampaign.type,
              status: newCampaign.status,
              visibility: newCampaign.visibility,
              objective: newCampaign.objective,
              budget: newCampaign.budget,
              spent: 0,
              payoutModel: newCampaign.payoutModel,
              payoutRate: newCampaign.payoutRate,
              destinationUrl: destUrl.slice(0, 500),
              brief: newCampaign.brief,
              deliverables,
              assetUrls,
              enrolledCreatorIds,
              startDate: newCampaign.startDate,
              endDate: newCampaign.endDate,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            if (newCampaign.visibility === "public" && newCampaign.status === "active") {
              await setDoc(doc(db, "publicCampaigns", id), {
                brandId: uid,
                ownerUid: uid,
                brandName: state.account.companyName.slice(0, 120),
                slug,
                title: newCampaign.title,
                type: newCampaign.type,
                status: "active",
                objective: newCampaign.objective,
                payoutModel: newCampaign.payoutModel,
                payoutRate: newCampaign.payoutRate,
                brief: newCampaign.brief,
                endDate: newCampaign.endDate,
                updatedAt: serverTimestamp(),
              });
            }

            for (const cid of enrolledCreatorIds) {
              const creator = state.creators.find((c) => c.id === cid);
              if (!creator) continue;
              const code = generateLinkCode(creator.handle);
              const linkId = `lnk_${Date.now()}_${code}`;
              const shortUrl = `https://agsk.me/r/${slug}/${code}`;
              await setDoc(doc(db, "brands", uid, "trackingLinks", linkId), {
                brandId: uid,
                ownerUid: uid,
                campaignId: id,
                creatorId: creator.id,
                code,
                shortUrl,
                destinationUrl: destUrl,
                clicks: 0,
                uniqueVisitors: 0,
                conversions: 0,
                revenue: 0,
                active: newCampaign.status === "active",
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              void syncTrackingLinkToEdge({
                code,
                slug,
                destinationUrl: destUrl,
                campaignId: id,
                creatorId: creator.id,
                brandId: uid,
                active: newCampaign.status === "active",
              });
            }

            writeActivity(
              state.account,
              "campaigns",
              input.status === "active" ? "Campaign published" : "Draft created",
              newCampaign.title,
              `${input.visibility} ${input.type} campaign · $${input.budget.toLocaleString()} budget.`
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `brands/${uid}/campaigns/${id}`);
          }
        })();
      } else {
        setState((prev) => {
          const autoLinks: TrackingLink[] = enrolledCreatorIds
            .map((cid) => prev.creators.find((c) => c.id === cid))
            .filter((c): c is Creator => Boolean(c))
            .map((creator) => {
              const code = generateLinkCode(creator.handle);
              const shortUrl = `https://agsk.me/r/${slug}/${code}`;
              void syncTrackingLinkToEdge({
                code,
                slug,
                destinationUrl: destUrl,
                campaignId: id,
                creatorId: creator.id,
                brandId: prev.account.id,
                active: input.status === "active",
              });
              return {
                id: `lnk_${Date.now()}_${code}`,
                campaignId: id,
                creatorId: creator.id,
                code,
                shortUrl,
                destinationUrl: destUrl,
                clicks: 0,
                uniqueVisitors: 0,
                conversions: 0,
                revenue: 0,
                createdAt,
                lastClickedAt: createdAt,
                active: input.status === "active",
              };
            });

          const evt: ActivityEvent = {
            id: `act_${Date.now()}`,
            timestamp: createdAt,
            actor: prev.account.contactName,
            actorRole: "Admin",
            category: "campaigns",
            action: input.status === "active" ? "Campaign published" : "Draft created",
            target: newCampaign.title,
            detail: `${input.visibility} ${input.type} campaign · $${input.budget.toLocaleString()} budget.`,
            ipAddress: "197.243.44.109",
          };

          return {
            ...prev,
            campaigns: [newCampaign, ...prev.campaigns],
            trackingLinks: [...autoLinks, ...prev.trackingLinks],
            activityLog: [evt, ...prev.activityLog],
          };
        });
      }

      notify(
        input.status === "active"
          ? `Published "${newCampaign.title}".`
          : `Saved draft "${newCampaign.title}".`,
        "success"
      );
      return newCampaign;
    },
    [isFirebaseLive, firebaseUser, state.account, state.creators, writeActivity, notify]
  );

  const updateCampaignStatus = useCallback(
    (campaignId: string, status: CampaignStatus) => {
      const campaign = state.campaigns.find((c) => c.id === campaignId);
      if (!campaign) return;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid, "campaigns", campaignId), {
              status,
              updatedAt: serverTimestamp(),
            });
            if (campaign.visibility === "public") {
              if (status === "active") {
                await setDoc(doc(db, "publicCampaigns", campaignId), {
                  brandId: uid,
                  ownerUid: uid,
                  brandName: state.account.companyName.slice(0, 120),
                  slug: campaign.slug,
                  title: campaign.title,
                  type: campaign.type,
                  status: "active",
                  objective: campaign.objective,
                  payoutModel: campaign.payoutModel,
                  payoutRate: campaign.payoutRate,
                  brief: campaign.brief,
                  endDate: campaign.endDate,
                  updatedAt: serverTimestamp(),
                });
              } else {
                await deleteDoc(doc(db, "publicCampaigns", campaignId)).catch(() => {});
              }
            }
            writeActivity(
              state.account,
              "campaigns",
              `Campaign ${status}`,
              campaign.title,
              `Changed campaign status from ${campaign.status} to ${status}.`
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/campaigns/${campaignId}`);
          }
        })();
      } else {
        setState((prev) => ({
          ...prev,
          campaigns: prev.campaigns.map((c) => (c.id === campaignId ? { ...c, status } : c)),
          trackingLinks: prev.trackingLinks.map((l) =>
            l.campaignId === campaignId ? { ...l, active: status === "active" } : l
          ),
        }));
        writeActivity(
          state.account,
          "campaigns",
          `Campaign ${status}`,
          campaign.title,
          `Changed campaign status from ${campaign.status} to ${status}.`
        );
      }
      notify(`Campaign marked as ${status}.`);
    },
    [isFirebaseLive, firebaseUser, state.campaigns, state.account, writeActivity, notify]
  );

  const reviewSubmission = useCallback(
    (submissionId: string, decision: "approved" | "rejected", note?: string) => {
      const sub = state.submissions.find((s) => s.id === submissionId);
      if (!sub || sub.status === decision) return;
      const creator = state.creators.find((c) => c.id === sub.creatorId);
      const campaign = state.campaigns.find((c) => c.id === sub.campaignId);
      const now = new Date().toISOString();

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid, "submissions", submissionId), {
              status: decision,
              reviewNote: note?.trim() || "",
              reviewedAt: now,
              updatedAt: serverTimestamp(),
            });
            if (decision === "approved" && campaign) {
              await updateDoc(doc(db, "brands", uid, "campaigns", campaign.id), {
                spent: campaign.spent + sub.payoutAmount,
                updatedAt: serverTimestamp(),
              });
            }
            writeActivity(
              state.account,
              "submissions",
              decision === "approved" ? "Submission approved" : "Submission rejected",
              sub.title,
              `${decision} @${creator?.handle ?? "creator"} deliverable.`
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/submissions/${submissionId}`);
          }
        })();
      } else {
        const shouldCreditSpend = decision === "approved" && sub.status !== "approved";
        const shouldRevertSpend = decision === "rejected" && sub.status === "approved";
        setState((prev) => ({
          ...prev,
          submissions: prev.submissions.map((s) =>
            s.id === submissionId
              ? { ...s, status: decision, reviewNote: note?.trim() || s.reviewNote, reviewedAt: now }
              : s
          ),
          campaigns: prev.campaigns.map((c) => {
            if (c.id !== sub.campaignId) return c;
            const delta = shouldCreditSpend ? sub.payoutAmount : shouldRevertSpend ? -sub.payoutAmount : 0;
            return { ...c, spent: Math.max(0, c.spent + delta) };
          }),
          billing: {
            ...prev.billing,
            walletBalance: Math.max(
              0,
              prev.billing.walletBalance +
                (shouldCreditSpend ? -sub.payoutAmount : shouldRevertSpend ? sub.payoutAmount : 0)
            ),
          },
        }));
        writeActivity(
          state.account,
          "submissions",
          decision === "approved" ? "Submission approved" : "Submission rejected",
          sub.title,
          decision === "approved"
            ? `Approved @${creator?.handle ?? "creator"} deliverable; queued $${sub.payoutAmount} payout.`
            : `Rejected @${creator?.handle ?? "creator"} deliverable${note?.trim() ? `: ${note.trim()}` : "."}`
        );
      }

      notify(
        decision === "approved" ? "Submission approved and payout queued." : "Submission rejected.",
        decision === "approved" ? "success" : "default"
      );

      if (creator?.email) {
        const branded = buildBrandedEmail({
          account: state.account,
          recipientName: creator.name,
          eyebrow: decision === "approved" ? "Deliverable Approved" : "Revision Requested",
          heading:
            decision === "approved"
              ? `Your submission "${sub.title}" was approved`
              : `Updates requested for "${sub.title}"`,
          intro:
            decision === "approved"
              ? `${state.account.companyName} approved your deliverable for ${campaign?.title || "our campaign"}. Your payout has been queued to your creator wallet.`
              : `${state.account.companyName} reviewed your deliverable for ${campaign?.title || "our campaign"} and requested adjustments before approval.`,
          details: [
            { label: "Campaign", value: campaign?.title || "Campaign Deliverable" },
            { label: "Platform", value: sub.platform },
            ...(decision === "approved"
              ? [{ label: "Queued Payout", value: `$${sub.payoutAmount.toLocaleString()}` }]
              : []),
            ...(note?.trim() ? [{ label: "Reviewer Note", value: note.trim() }] : []),
          ],
          ctaLabel: "Open creator workspace",
          ctaUrl: "https://agaseke.me",
        });

        void sendEmailViaWorker({
          toEmail: creator.email,
          subject:
            decision === "approved"
              ? `${state.account.companyName} approved "${sub.title}" ($${sub.payoutAmount})`
              : `${state.account.companyName}: revision needed on "${sub.title}"`,
          textBody: branded.textBody,
          htmlBody: branded.htmlBody,
          category: "submission-review",
          brandUsername: branded.brandUsername,
          companyName: branded.companyName,
          replyToEmail: branded.replyToEmail,
        }).catch(() => {});
      }
    },
    [isFirebaseLive, firebaseUser, state.submissions, state.creators, state.campaigns, state.account, writeActivity, notify]
  );

  const respondToApplication = useCallback(
    (applicationId: string, decision: "accepted" | "declined") => {
      const app = state.applications.find((a) => a.id === applicationId);
      if (!app || app.status !== "pending") return;
      const creator = state.creators.find((c) => c.id === app.creatorId);
      const campaign = state.campaigns.find((c) => c.id === app.campaignId);
      if (!creator || !campaign) return;

      const code = generateLinkCode(creator.handle);
      const shortUrl = `https://agsk.me/r/${campaign.slug}/${code}`;
      const fallbackHost = state.account.domain?.trim() || "brands.agaseke.me";
      const destUrl = campaign.destinationUrl || `https://${fallbackHost}/${campaign.slug}`;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid, "applications", applicationId), {
              status: decision,
              updatedAt: serverTimestamp(),
            });
            if (decision === "accepted") {
              const linkId = `lnk_${Date.now()}_${code}`;
              await setDoc(doc(db, "brands", uid, "trackingLinks", linkId), {
                brandId: uid,
                ownerUid: uid,
                campaignId: campaign.id,
                creatorId: creator.id,
                code,
                shortUrl,
                destinationUrl: destUrl,
                clicks: 0,
                uniqueVisitors: 0,
                conversions: 0,
                revenue: 0,
                active: campaign.status === "active",
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              void syncTrackingLinkToEdge({
                code,
                slug: campaign.slug,
                destinationUrl: destUrl,
                campaignId: campaign.id,
                creatorId: creator.id,
                brandId: uid,
                active: campaign.status === "active",
              });
            }
            writeActivity(
              state.account,
              "creators",
              decision === "accepted" ? "Application accepted" : "Application declined",
              `${creator.name} → ${campaign.title}`,
              decision === "accepted"
                ? `Enrolled @${creator.handle} and issued unique link.`
                : `Declined application from @${creator.handle}.`
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/applications/${applicationId}`);
          }
        })();
      } else {
        setState((prev) => {
          const existingLink = prev.trackingLinks.find(
            (l) => l.campaignId === campaign.id && l.creatorId === creator.id
          );
          const now = new Date().toISOString();
          const newLinks = [...prev.trackingLinks];
          if (decision === "accepted" && !existingLink) {
            newLinks.unshift({
              id: `lnk_${Date.now()}_${code}`,
              campaignId: campaign.id,
              creatorId: creator.id,
              code,
              shortUrl,
              destinationUrl: destUrl,
              clicks: 0,
              uniqueVisitors: 0,
              conversions: 0,
              revenue: 0,
              createdAt: now,
              lastClickedAt: now,
              active: campaign.status === "active",
            });
            void syncTrackingLinkToEdge({
              code,
              slug: campaign.slug,
              destinationUrl: destUrl,
              campaignId: campaign.id,
              creatorId: creator.id,
              brandId: prev.account.id,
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
          };
        });
        writeActivity(
          state.account,
          "creators",
          decision === "accepted" ? "Application accepted" : "Application declined",
          `${creator.name} → ${campaign.title}`,
          decision === "accepted"
            ? `Enrolled @${creator.handle} and issued unique link ${shortUrl.replace("https://", "")}.`
            : `Declined application from @${creator.handle}.`
        );
      }

      notify(
        decision === "accepted"
          ? "Creator accepted and unique tracking link generated."
          : "Application declined.",
        decision === "accepted" ? "success" : "default"
      );

      if (creator.email) {
        const branded = buildBrandedEmail({
          account: state.account,
          recipientName: creator.name,
          eyebrow: decision === "accepted" ? "Application Accepted" : "Application Update",
          heading:
            decision === "accepted"
              ? `Welcome to "${campaign.title}"`
              : `Update regarding "${campaign.title}"`,
          intro:
            decision === "accepted"
              ? `${state.account.companyName} accepted your application. Your unique attribution tracking link is active and ready for your deliverables.`
              : `Thank you for applying to ${campaign.title} with ${state.account.companyName}. We are unable to include your channel in this batch, and we'll keep your profile for future briefs.`,
          details:
            decision === "accepted"
              ? [
                  { label: "Campaign", value: campaign.title },
                  { label: "Tracking Link", value: shortUrl },
                  { label: "Payout Rate", value: `$${campaign.payoutRate}` },
                ]
              : [{ label: "Campaign", value: campaign.title }],
          ctaLabel: decision === "accepted" ? "View brief & tracking link" : undefined,
          ctaUrl: decision === "accepted" ? shortUrl : undefined,
        });

        void sendEmailViaWorker({
          toEmail: creator.email,
          subject:
            decision === "accepted"
              ? `${state.account.companyName} accepted your application for ${campaign.title}`
              : `${state.account.companyName}: application update for ${campaign.title}`,
          textBody: branded.textBody,
          htmlBody: branded.htmlBody,
          category: "application-response",
          brandUsername: branded.brandUsername,
          companyName: branded.companyName,
          replyToEmail: branded.replyToEmail,
        }).catch(() => {});
      }
    },
    [isFirebaseLive, firebaseUser, state.applications, state.creators, state.campaigns, state.account, writeActivity, notify]
  );

  const generateTrackingLink = useCallback(
    (campaignId: string, creatorId: string): TrackingLink | null => {
      const campaign = state.campaigns.find((c) => c.id === campaignId);
      const creator = state.creators.find((c) => c.id === creatorId);
      if (!campaign || !creator) return null;

      const existing = state.trackingLinks.find(
        (l) => l.campaignId === campaignId && l.creatorId === creatorId
      );
      if (existing) {
        notify("Unique link already assigned to this creator.");
        return existing;
      }

      const code = generateLinkCode(creator.handle);
      const now = new Date().toISOString();
      const fallbackHost = state.account.domain?.trim() || "brands.agaseke.me";
      const destUrl = campaign.destinationUrl || `https://${fallbackHost}/${campaign.slug}`;
      const link: TrackingLink = {
        id: `lnk_${Date.now()}_${code}`,
        campaignId,
        creatorId,
        code,
        shortUrl: `https://agsk.me/r/${campaign.slug}/${code}`,
        destinationUrl: destUrl,
        clicks: 0,
        uniqueVisitors: 0,
        conversions: 0,
        revenue: 0,
        createdAt: now,
        lastClickedAt: now,
        active: true,
      };

      void syncTrackingLinkToEdge({
        code,
        slug: campaign.slug,
        destinationUrl: destUrl,
        campaignId,
        creatorId,
        brandId: state.account.id,
        active: true,
      });

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void setDoc(doc(db, "brands", uid, "trackingLinks", link.id), {
          brandId: uid,
          ownerUid: uid,
          campaignId,
          creatorId,
          code,
          shortUrl: link.shortUrl,
          destinationUrl: destUrl,
          clicks: 0,
          uniqueVisitors: 0,
          conversions: 0,
          revenue: 0,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `brands/${uid}/trackingLinks/${link.id}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          trackingLinks: [link, ...prev.trackingLinks],
          campaigns: prev.campaigns.map((c) =>
            c.id === campaignId && !c.enrolledCreatorIds.includes(creatorId)
              ? { ...c, enrolledCreatorIds: [...c.enrolledCreatorIds, creatorId] }
              : c
          ),
        }));
      }

      writeActivity(
        state.account,
        "links",
        "Tracking link issued",
        link.shortUrl.replace("https://", ""),
        `Assigned unique attribution link to @${creator.handle} for ${campaign.title}.`
      );
      notify("Unique tracking link ready.", "success");
      return link;
    },
    [isFirebaseLive, firebaseUser, state.campaigns, state.creators, state.trackingLinks, state.account, writeActivity, notify]
  );

  const toggleTrackingLink = useCallback(
    (linkId: string) => {
      const link = state.trackingLinks.find((l) => l.id === linkId);
      if (!link) return;
      const campaign = state.campaigns.find((c) => c.id === link.campaignId);
      const nextActive = !link.active;

      void syncTrackingLinkToEdge({
        code: link.code,
        slug: campaign?.slug || "campaign",
        destinationUrl: link.destinationUrl,
        campaignId: link.campaignId,
        creatorId: link.creatorId,
        brandId: state.account.id,
        active: nextActive,
      });

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void updateDoc(doc(db, "brands", uid, "trackingLinks", linkId), {
          active: nextActive,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/trackingLinks/${linkId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          trackingLinks: prev.trackingLinks.map((l) =>
            l.id === linkId ? { ...l, active: nextActive } : l
          ),
        }));
      }

      writeActivity(
        state.account,
        "links",
        nextActive ? "Tracking link resumed" : "Tracking link paused",
        link.shortUrl.replace("https://", ""),
        `Link tracking set to ${nextActive ? "active" : "paused"}.`
      );
    },
    [isFirebaseLive, firebaseUser, state.trackingLinks, state.campaigns, state.account, writeActivity]
  );

  const simulateLinkClick = useCallback(
    (linkId: string, withConversion = false) => {
      const link = state.trackingLinks.find((l) => l.id === linkId);
      if (!link || !link.active) return;
      const now = new Date().toISOString();
      const addedClicks = 12;
      const addedUnique = 10;
      const addedConv = withConversion ? 2 : 1;
      const addedRev = addedConv * 30;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void updateDoc(doc(db, "brands", uid, "trackingLinks", linkId), {
          clicks: link.clicks + addedClicks,
          uniqueVisitors: link.uniqueVisitors + addedUnique,
          conversions: link.conversions + addedConv,
          revenue: link.revenue + addedRev,
          lastClickedAt: now,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/trackingLinks/${linkId}`)
        );
      } else {
        setState((prev) => ({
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
                ? { ...pt, clicks: pt.clicks + addedClicks, conversions: pt.conversions + addedConv }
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
        }));
      }
      notify("Recorded +12 attributed clicks on tracking link.");
    },
    [isFirebaseLive, firebaseUser, state.trackingLinks, notify]
  );

  const inviteCreatorToCampaign = useCallback(
    (creatorId: string, campaignId: string) => {
      const link = generateTrackingLink(campaignId, creatorId);
      const creator = state.creators.find((c) => c.id === creatorId);
      const campaign = state.campaigns.find((c) => c.id === campaignId);
      if (creator && campaign) {
        writeActivity(
          state.account,
          "creators",
          "Creator invited",
          `${creator.name} → ${campaign.title}`,
          `Sent campaign invite via agaseke.me to @${creator.handle} and issued unique tracking link.`
        );

        if (creator.email) {
          const branded = buildBrandedEmail({
            account: state.account,
            recipientName: creator.name,
            eyebrow: "Campaign Invitation",
            heading: `Collaborate with ${state.account.companyName}`,
            intro: campaign.brief,
            details: [
              { label: "Campaign", value: campaign.title },
              { label: "Format", value: campaign.type.toUpperCase() },
              { label: "Payout Rate", value: `$${campaign.payoutRate}` },
              ...(link ? [{ label: "Your Unique Link", value: link.shortUrl }] : []),
            ],
            ctaLabel: "Open campaign brief",
            ctaUrl: link?.shortUrl || "https://agaseke.me",
          });

          void sendEmailViaWorker({
            toEmail: creator.email,
            subject: `${state.account.companyName} invited you to "${campaign.title}"`,
            textBody: branded.textBody,
            htmlBody: branded.htmlBody,
            category: "campaign-invite",
            brandUsername: branded.brandUsername,
            companyName: branded.companyName,
            replyToEmail: branded.replyToEmail,
          }).catch(() => {});
        }
      }
    },
    [generateTrackingLink, state.creators, state.campaigns, state.account, writeActivity]
  );

  const inviteExternalCreator = useCallback(
    async (input: {
      name: string;
      handle: string;
      email: string;
      platform: Creator["primaryPlatform"];
      niche: string;
      campaignId?: string;
    }): Promise<Creator> => {
      const cleanHandle = input.handle.replace(/^@/, "").trim().toLowerCase() || "creator";
      const words = input.name.trim().split(/\s+/);
      const initials = ((words[0]?.[0] || "C") + (words[1]?.[0] || words[0]?.[1] || "")).toUpperCase();
      const inviteCode = `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const inviteId = `inv_${Date.now()}`;
      const linkedCampaign = input.campaignId
        ? state.campaigns.find((c) => c.id === input.campaignId)
        : undefined;
      const inviteUrl = `https://agaseke.me/invite/${inviteCode}`;

      const branded = buildBrandedEmail({
        account: state.account,
        recipientName: input.name.trim(),
        eyebrow: "Creator Partnership Invitation",
        heading: `${state.account.companyName} invited you to partner`,
        intro: linkedCampaign
          ? `We'd love to collaborate with you on "${linkedCampaign.title}". Sign in with Google using your private invite code to access the brief and your tracking link.`
          : `${state.account.companyName} uses Agaseke to run creator briefs, approve deliverables, and send fast payouts. Accept your invite below to join our creator roster.`,
        details: [
          { label: "Invite Code", value: inviteCode },
          { label: "Platform", value: input.platform },
          ...(linkedCampaign ? [{ label: "Campaign", value: linkedCampaign.title }] : []),
        ],
        ctaLabel: "Accept creator invitation",
        ctaUrl: inviteUrl,
        closingNote: "Use Google Sign-In on agaseke.me to verify your creator profile and claim this invitation.",
      });

      let sesMessageId = "";
      try {
        const emailRes = await sendEmailViaWorker({
          toEmail: input.email.trim(),
          subject: `${state.account.companyName} invited you to collaborate`,
          textBody: branded.textBody,
          htmlBody: branded.htmlBody,
          category: "creator-invite",
          brandUsername: branded.brandUsername,
          companyName: branded.companyName,
          replyToEmail: branded.replyToEmail,
        });
        sesMessageId = emailRes.messageId;
      } catch {
        // Non-blocking if Worker URL not deployed yet
      }

      const newCreator: Creator = {
        id: inviteId,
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
        sesMessageId,
      };

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        try {
          await setDoc(doc(db, "brands", uid, "invites", inviteId), {
            brandId: uid,
            ownerUid: uid,
            name: newCreator.name.slice(0, 100),
            handle: cleanHandle.slice(0, 60),
            email: newCreator.email.slice(0, 160),
            platform: newCreator.primaryPlatform,
            niche: newCreator.niche.slice(0, 80),
            ...(input.campaignId ? { campaignId: input.campaignId } : {}),
            inviteCode,
            ...(sesMessageId ? { sesMessageId } : {}),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `brands/${uid}/invites/${inviteId}`);
        }
      } else {
        setState((prev) => ({
          ...prev,
          creators: [newCreator, ...prev.creators],
        }));
      }

      writeActivity(
        state.account,
        "creators",
        "External invite sent",
        `${newCreator.name} (@${newCreator.handle})`,
        `Invited partner via ${newCreator.email} (code ${inviteCode})${
          sesMessageId ? ` · SES ref ${sesMessageId}` : ""
        }.`
      );
      notify(`Invite queued for ${newCreator.name}.`, "success");
      return newCreator;
    },
    [isFirebaseLive, firebaseUser, state.account, writeActivity, notify]
  );

  const switchPlan = useCallback(
    (planId: PlanId, cycle: BillingCycle) => {
      const plan = PLANS.find((p) => p.id === planId);
      if (!plan) return;
      const unitPrice = cycle === "annual" ? plan.annualMonthlyPrice * 12 : plan.monthlyPrice;
      const invoiceId = `INV-2026-${Math.floor(150 + Math.random() * 840)}`;
      const defaultMethod = state.billing.paymentMethods.find((m) => m.isDefault);
      const methodLabel = defaultMethod
        ? `${defaultMethod.brand} •••• ${defaultMethod.last4}`
        : "Visa •••• 4821";
      const desc = `${plan.name} Plan — ${cycle === "annual" ? "Annual" : "Monthly"} Subscription`;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid), {
              planId,
              billingCycle: cycle,
              updatedAt: serverTimestamp(),
            });
            await setDoc(doc(db, "brands", uid, "invoices", invoiceId), {
              ownerUid: uid,
              date: serverTimestamp(),
              description: desc,
              amount: unitPrice,
              status: "paid",
              method: methodLabel,
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}`);
          }
        })();
      } else {
        setState((prev) => ({
          ...prev,
          billing: {
            ...prev.billing,
            planId,
            cycle,
            invoices: [
              {
                id: invoiceId,
                date: new Date().toISOString(),
                description: desc,
                amount: unitPrice,
                status: "paid",
                method: methodLabel,
              },
              ...prev.billing.invoices,
            ],
          },
        }));
      }
      writeActivity(
        state.account,
        "billing",
        "Subscription updated",
        `${plan.name} (${cycle})`,
        `Switched plan to ${plan.name} billed ${cycle} ($${unitPrice.toLocaleString()}).`
      );
      notify("Subscription plan updated.", "success");
    },
    [isFirebaseLive, firebaseUser, state.billing.paymentMethods, state.account, writeActivity, notify]
  );

  const topUpWallet = useCallback(
    (amount: number, paymentMethodId: string) => {
      if (amount <= 0) return;
      const method =
        state.billing.paymentMethods.find((m) => m.id === paymentMethodId) ||
        state.billing.paymentMethods[0];
      const invoiceId = `INV-2026-${Math.floor(150 + Math.random() * 840)}`;
      const methodLabel = method ? `${method.brand} •••• ${method.last4}` : "Card";

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid), {
              walletBalance: state.billing.walletBalance + amount,
              updatedAt: serverTimestamp(),
            });
            await setDoc(doc(db, "brands", uid, "invoices", invoiceId), {
              ownerUid: uid,
              date: serverTimestamp(),
              description: "Creator Payout Wallet Top-Up",
              amount,
              status: "paid",
              method: methodLabel,
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}`);
          }
        })();
      } else {
        setState((prev) => ({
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
                method: methodLabel,
              },
              ...prev.billing.invoices,
            ],
          },
        }));
      }
      writeActivity(
        state.account,
        "billing",
        "Wallet topped up",
        invoiceId,
        `Added $${amount.toLocaleString()} via ${methodLabel}.`
      );
      notify(`Added $${amount.toLocaleString()} to payout wallet.`, "success");
    },
    [isFirebaseLive, firebaseUser, state.billing.paymentMethods, state.billing.walletBalance, state.account, writeActivity, notify]
  );

  const addPaymentMethod = useCallback(
    (input: { kind: "card" | "momo"; label: string; brand: string; last4: string; expiry?: string }) => {
      const id = `pm_${Date.now()}`;
      const isDefault = state.billing.paymentMethods.length === 0;
      const last4 = input.last4.slice(-4);

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void setDoc(doc(db, "brands", uid, "paymentMethods", id), {
          ownerUid: uid,
          kind: input.kind,
          label: input.label.trim().slice(0, 80),
          brand: input.brand.slice(0, 40),
          last4,
          ...(input.expiry ? { expiry: input.expiry.slice(0, 10) } : {}),
          isDefault,
          createdAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `brands/${uid}/paymentMethods/${id}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          billing: {
            ...prev.billing,
            paymentMethods: [
              ...prev.billing.paymentMethods,
              {
                id,
                kind: input.kind,
                label: input.label.trim(),
                brand: input.brand,
                last4,
                expiry: input.expiry,
                isDefault,
              },
            ],
          },
        }));
      }
      writeActivity(
        state.account,
        "billing",
        "Payment method added",
        `${input.brand} •••• ${last4}`,
        `Added ${input.label.trim()} to brand billing settings.`
      );
      notify("Payment method saved.", "success");
    },
    [isFirebaseLive, firebaseUser, state.billing.paymentMethods.length, state.account, writeActivity, notify]
  );

  const setDefaultPaymentMethod = useCallback(
    (methodId: string) => {
      const method = state.billing.paymentMethods.find((m) => m.id === methodId);
      if (!method) return;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            const batch = writeBatch(db);
            for (const pm of state.billing.paymentMethods) {
              batch.update(doc(db, "brands", uid, "paymentMethods", pm.id), {
                isDefault: pm.id === methodId,
              });
            }
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/paymentMethods`);
          }
        })();
      } else {
        setState((prev) => ({
          ...prev,
          billing: {
            ...prev.billing,
            paymentMethods: prev.billing.paymentMethods.map((m) => ({
              ...m,
              isDefault: m.id === methodId,
            })),
          },
        }));
      }
      writeActivity(
        state.account,
        "billing",
        "Default payment changed",
        `${method.brand} •••• ${method.last4}`,
        `Set ${method.label} as default billing method.`
      );
      notify("Default payment method updated.");
    },
    [isFirebaseLive, firebaseUser, state.billing.paymentMethods, state.account, writeActivity, notify]
  );

  const removePaymentMethod = useCallback(
    (methodId: string) => {
      const method = state.billing.paymentMethods.find((m) => m.id === methodId);
      if (!method || state.billing.paymentMethods.length <= 1) return;

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void deleteDoc(doc(db, "brands", uid, "paymentMethods", methodId)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `brands/${uid}/paymentMethods/${methodId}`)
        );
      } else {
        setState((prev) => {
          const remaining = prev.billing.paymentMethods.filter((m) => m.id !== methodId);
          if (method.isDefault && remaining[0]) {
            remaining[0] = { ...remaining[0], isDefault: true };
          }
          return {
            ...prev,
            billing: { ...prev.billing, paymentMethods: remaining },
          };
        });
      }
      writeActivity(
        state.account,
        "billing",
        "Payment method removed",
        `${method.brand} •••• ${method.last4}`,
        `Removed ${method.label} from brand billing.`
      );
      notify("Payment method removed.");
    },
    [isFirebaseLive, firebaseUser, state.billing.paymentMethods, state.account, writeActivity, notify]
  );

  const updateBillingDetails = useCallback(
    (input: { companyName: string; taxId: string; billingAddress: string; email: string }) => {
      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void (async () => {
          try {
            await updateDoc(doc(db, "brands", uid), {
              companyName: input.companyName.trim().slice(0, 120),
              updatedAt: serverTimestamp(),
            });
            await updateDoc(doc(db, "brands", uid, "private", "profile"), {
              email: input.email.trim().slice(0, 160),
              taxId: input.taxId.trim().slice(0, 64),
              billingAddress: input.billingAddress.trim().slice(0, 240),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}/private/profile`);
          }
        })();
      } else {
        setState((prev) => ({
          ...prev,
          account: {
            ...prev.account,
            companyName: input.companyName.trim(),
            taxId: input.taxId.trim(),
            billingAddress: input.billingAddress.trim(),
            email: input.email.trim(),
          },
        }));
      }
      writeActivity(
        state.account,
        "account",
        "Billing profile updated",
        input.companyName.trim(),
        `Updated invoice recipient email and tax ID (${input.taxId.trim()}).`
      );
      notify("Billing details saved.", "success");
    },
    [isFirebaseLive, firebaseUser, state.account, writeActivity, notify]
  );

  const updateBrandKit = useCallback(
    (input: {
      companyName: string;
      username: string;
      logoUrl?: string;
      primaryColor: string;
      secondaryColor?: string;
      tagline?: string;
      replyToEmail?: string;
    }) => {
      const safeName = sanitizeCompanyDisplayName(input.companyName);
      const safeUsername = sanitizeBrandUsername(input.username || safeName);
      const safePrimary = normalizeHexColor(input.primaryColor, DEFAULT_BRAND_COLOR);
      const safeSecondary = normalizeHexColor(input.secondaryColor, "#0A0A0A");
      const safeLogo = input.logoUrl?.trim() && isSafeLogoUrl(input.logoUrl.trim())
        ? input.logoUrl.trim().slice(0, 500)
        : undefined;
      const safeTagline = (input.tagline || "").trim().slice(0, 140) || undefined;
      const safeReplyTo = (input.replyToEmail || state.account.email).trim().slice(0, 160);

      if (isFirebaseLive && firebaseUser) {
        const uid = firebaseUser.uid;
        void updateDoc(doc(db, "brands", uid), {
          companyName: safeName.slice(0, 120),
          username: safeUsername,
          primaryColor: safePrimary,
          secondaryColor: safeSecondary,
          logoUrl: safeLogo || "",
          tagline: safeTagline || "",
          replyToEmail: safeReplyTo,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `brands/${uid}`));
      } else {
        setState((prev) => ({
          ...prev,
          account: {
            ...prev.account,
            companyName: safeName,
            username: safeUsername,
            logoUrl: safeLogo,
            primaryColor: safePrimary,
            secondaryColor: safeSecondary,
            tagline: safeTagline,
            replyToEmail: safeReplyTo,
          },
        }));
      }

      writeActivity(
        state.account,
        "account",
        "Brand kit updated",
        formatBrandSenderEmail(safeUsername),
        `Updated white-label portal & sender identity to "${safeName}" <${formatBrandSenderEmail(safeUsername)}> (${safePrimary}).`
      );
      notify("Brand kit and email identity saved.", "success");
    },
    [isFirebaseLive, firebaseUser, state.account, writeActivity, notify]
  );

  const sendBrandedTestEmail = useCallback(
    async (
      toEmail: string,
      templateKind: "invite" | "approval" | "accepted"
    ): Promise<{ fromEmail: string; messageId: string; queuedLocalPreview?: boolean }> => {
      const cleanTo = toEmail.trim();
      const activeCmp = state.campaigns[0];
      const branded =
        templateKind === "approval"
          ? buildBrandedEmail({
              account: state.account,
              recipientName: "Kigali Creator",
              eyebrow: "Deliverable Approved",
              heading: `Your submission for "${activeCmp?.title || "Launch Campaign"}" is approved`,
              intro: `${state.account.companyName} approved your deliverable. Payout funds have been released to your creator wallet.`,
              details: [
                { label: "Campaign", value: activeCmp?.title || "Launch Campaign" },
                { label: "Approved Payout", value: `$${activeCmp?.payoutRate || 350}` },
                { label: "Sender Identity", value: formatBrandSenderEmail(state.account.username) },
              ],
              ctaLabel: "Open payout receipt",
              ctaUrl: "https://agaseke.me",
            })
          : templateKind === "accepted"
          ? buildBrandedEmail({
              account: state.account,
              recipientName: "Kigali Creator",
              eyebrow: "Application Accepted",
              heading: `You're enrolled in "${activeCmp?.title || "Creator Campaign"}"`,
              intro: `${state.account.companyName} accepted your campaign pitch. Share your unique tracking link across your deliverables to attribute clicks and conversions.`,
              details: [
                { label: "Campaign", value: activeCmp?.title || "Creator Campaign" },
                { label: "Tracking Link", value: `https://agsk.me/r/${activeCmp?.slug || "launch"}/demo99` },
                { label: "Payout Rate", value: `$${activeCmp?.payoutRate || 350}` },
              ],
              ctaLabel: "Open creator brief",
              ctaUrl: "https://agaseke.me",
            })
          : buildBrandedEmail({
              account: state.account,
              recipientName: "Kigali Creator",
              eyebrow: "Creator Partnership Invitation",
              heading: `${state.account.companyName} invited you to collaborate`,
              intro: `${state.account.companyName} invited you to join our creator partner roster on Agaseke. Review our brand kit and claim your unique tracking link.`,
              details: [
                { label: "Campaign", value: activeCmp?.title || "Partner Program" },
                { label: "Invite Code", value: "INV-PREVIEW" },
                { label: "Sender Identity", value: formatBrandSenderEmail(state.account.username) },
              ],
              ctaLabel: "Accept creator invitation",
              ctaUrl: "https://agaseke.me/invite/INV-PREVIEW",
            });

      const res = await sendEmailViaWorker({
        toEmail: cleanTo,
        subject: `[Test] ${state.account.companyName} · ${branded.senderEmail}`,
        textBody: branded.textBody,
        htmlBody: branded.htmlBody,
        category: "brand-kit-preview",
        brandUsername: branded.brandUsername,
        companyName: branded.companyName,
        replyToEmail: branded.replyToEmail,
      });

      writeActivity(
        state.account,
        "account",
        "Branded test email sent",
        cleanTo,
        `Dispatched ${templateKind} template from ${res.fromEmail || branded.fromHeader} (${res.messageId}).`
      );
      notify(`Test email queued from ${res.fromEmail || branded.fromHeader}.`, "success");
      return {
        fromEmail: res.fromEmail || branded.fromHeader,
        messageId: res.messageId,
        queuedLocalPreview: res.queuedLocalPreview,
      };
    },
    [state.account, state.campaigns, writeActivity, notify]
  );

  return (
    <AppContext.Provider
      value={{
        state,
        authReady,
        firebaseCreatorsCount,
        toasts,
        notify,
        dismissToast,
        signUpWithWorkEmail,
        signInWithWorkEmail,
        resendVerificationEmail,
        refreshVerificationStatus,
        enterDemoWorkspace,
        signOutBrand,
        resetDemoData,
        syncSampleCreatorsToFirestore,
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
        updateBrandKit,
        sendBrandedTestEmail,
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
