export type CampaignType = "video" | "photo" | "link";
export type CampaignStatus = "active" | "draft" | "paused" | "completed";
export type CampaignVisibility = "public" | "invite_only";
export type SubmissionStatus = "pending" | "approved" | "rejected";
export type ApplicationStatus = "pending" | "accepted" | "declined";
export type CreatorRelationship = "active" | "invited" | "available";
export type PlanId = "starter" | "growth" | "enterprise";
export type BillingCycle = "monthly" | "annual";
export type AuthMode = "demo" | "firebase_unverified" | "firebase_verified";
export type ActivityCategory =
  | "campaigns"
  | "submissions"
  | "creators"
  | "links"
  | "ai"
  | "billing"
  | "account";

export type WorkspaceTab =
  | "overview"
  | "campaigns"
  | "creators"
  | "ai"
  | "billing"
  | "brandkit"
  | "activity";

export interface BrandAccount {
  id: string;
  companyName: string;
  username: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor?: string;
  tagline?: string;
  replyToEmail?: string;
  domain: string;
  contactName: string;
  email: string;
  role: string;
  industry: string;
  location: string;
  taxId: string;
  billingAddress: string;
  authenticated: boolean;
  authMode: AuthMode;
  firebaseUid?: string;
}

export interface Creator {
  id: string;
  name: string;
  handle: string; // agaseke.me/@handle
  email: string;
  avatar?: string;
  initials: string;
  niche: string;
  location: string;
  verified: boolean;
  authProvider?: "google.com";
  externalInvite?: boolean;
  primaryPlatform: "YouTube" | "TikTok" | "Instagram" | "X";
  followers: number;
  avgViews: number;
  engagementRate: number; // percentage e.g. 6.4
  completedCampaigns: number;
  totalClicksGenerated: number;
  relationship: CreatorRelationship;
  audienceTopCities: string[];
  audienceAgeSplit: string;
  rateRange: string;
  invitedToCampaignId?: string;
  inviteCode?: string;
  sesMessageId?: string;
}

export interface CampaignTimePoint {
  date: string;
  views: number;
  clicks: number;
  conversions: number;
  spend: number;
}

export interface Campaign {
  id: string;
  slug: string;
  title: string;
  type: CampaignType;
  status: CampaignStatus;
  visibility: CampaignVisibility;
  objective: "Awareness" | "Traffic" | "Conversions" | "Product Launch";
  budget: number;
  spent: number;
  payoutModel: "per_deliverable" | "per_click" | "per_conversion";
  payoutRate: number; // USD
  destinationUrl?: string;
  brief: string;
  deliverables: string[];
  assetUrls?: string[];
  startDate: string;
  endDate: string;
  coverImage?: string;
  createdAt: string;
  enrolledCreatorIds: string[];
  series: CampaignTimePoint[];
}

export interface Submission {
  id: string;
  campaignId: string;
  creatorId: string;
  type: CampaignType;
  platform: "YouTube" | "TikTok" | "Instagram" | "X" | "Web";
  title: string;
  postUrl: string;
  thumbnail?: string;
  mediaUrl?: string;
  r2Key?: string;
  caption: string;
  submittedAt: string;
  status: SubmissionStatus;
  reviewNote?: string;
  reviewedAt?: string;
  payoutAmount: number;
  metrics: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    clicks: number;
    conversions: number;
  };
}

export interface TrackingLink {
  id: string;
  campaignId: string;
  creatorId: string;
  code: string;
  shortUrl: string; // https://agsk.me/r/<slug>/<code>
  destinationUrl: string;
  clicks: number;
  uniqueVisitors: number;
  conversions: number;
  revenue: number;
  createdAt: string;
  lastClickedAt: string;
  active: boolean;
}

export interface CampaignApplication {
  id: string;
  campaignId: string;
  creatorId: string;
  pitch: string;
  proposedRate: number;
  appliedAt: string;
  status: ApplicationStatus;
}

export interface PaymentMethod {
  id: string;
  kind: "card" | "momo";
  label: string;
  brand: string;
  last4: string;
  expiry?: string;
  isDefault: boolean;
}

export interface Invoice {
  id: string;
  date: string;
  description: string;
  amount: number;
  status: "paid" | "pending";
  method: string;
}

export interface BillingState {
  planId: PlanId;
  cycle: BillingCycle;
  renewalDate: string;
  walletBalance: number;
  escrowedBalance: number;
  seatsUsed: number;
  paymentMethods: PaymentMethod[];
  invoices: Invoice[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  category: ActivityCategory;
  action: string;
  target: string;
  detail: string;
  ipAddress: string;
}

export interface AiStrategyPlan {
  recommendedTitle: string;
  primaryFormat: CampaignType;
  summary: string;
  budgetSplit: Array<{
    channel: string;
    percentage: number;
    amount: number;
    note: string;
  }>;
  creatorMix: Array<{
    tier: string;
    count: number;
    payoutPerCreator: number;
    focus: string;
  }>;
  contentAngles: Array<{
    hook: string;
    format: string;
    cta: string;
  }>;
  projectedMetrics: {
    estimatedViews: string;
    estimatedClicks: string;
    estimatedConversions: string;
    targetCpa: string;
  };
  suggestedBrief: string;
}

export interface AiOptimizationResult {
  headline: string;
  topSignal: string;
  watchout: string;
  actions: Array<{
    priority: string;
    action: string;
    expectedImpact: string;
    rationale: string;
  }>;
}

export interface CampaignDraftPrefill {
  title?: string;
  type?: CampaignType;
  budget?: number;
  objective?: Campaign["objective"];
  brief?: string;
}

export interface AppState {
  account: BrandAccount;
  campaigns: Campaign[];
  creators: Creator[];
  submissions: Submission[];
  trackingLinks: TrackingLink[];
  applications: CampaignApplication[];
  billing: BillingState;
  activityLog: ActivityEvent[];
}
