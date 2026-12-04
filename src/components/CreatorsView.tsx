import React, { useMemo, useState } from "react";
import { Check, Copy, Loader2, Search, UserPlus, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatExact, formatNumber } from "../lib/format";
import { CreatorAvatar } from "./BrandMark";
import type { Creator, CreatorRelationship } from "../types";

export function CreatorsView() {
  const {
    state,
    firebaseCreatorsCount,
    syncSampleCreatorsToFirestore,
    inviteCreatorToCampaign,
    inviteExternalCreator,
    notify,
  } = useApp();
  const [query, setQuery] = useState("");
  const [relFilter, setRelFilter] = useState<"all" | CreatorRelationship>("all");
  const [platformFilter, setPlatformFilter] = useState<"all" | Creator["primaryPlatform"]>("all");
  const [selectedCreator, setSelectedCreator] = useState<Creator | null>(null);
  const [inviteCampaignId, setInviteCampaignId] = useState("");

  // External creator invite modal
  const [externalOpen, setExternalOpen] = useState(false);
  const [extName, setExtName] = useState("");
  const [extHandle, setExtHandle] = useState("");
  const [extEmail, setExtEmail] = useState("");
  const [extPlatform, setExtPlatform] = useState<Creator["primaryPlatform"]>("Instagram");
  const [extNiche, setExtNiche] = useState("");
  const [extCampaignId, setExtCampaignId] = useState("");
  const [extError, setExtError] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [syncingCreators, setSyncingCreators] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [createdSesRef, setCreatedSesRef] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const openCampaigns = useMemo(
    () => state.campaigns.filter((c) => c.status === "active" || c.status === "draft"),
    [state.campaigns]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.creators.filter((c) => {
      if (relFilter !== "all" && c.relationship !== relFilter) return false;
      if (platformFilter !== "all" && c.primaryPlatform !== platformFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.handle.toLowerCase().includes(q) &&
        !c.niche.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.creators, query, relFilter, platformFilter]);

  const handleCopyInvite = (code: string) => {
    const url = `https://agaseke.me/invite/${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCode(code);
    notify("Copied creator invite link.");
    window.setTimeout(() => setCopiedCode(null), 1600);
  };

  const handleExternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (extName.trim().length < 2) {
      setExtError("Enter the creator's name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extEmail.trim())) {
      setExtError("Enter a valid email address.");
      return;
    }
    setSendingInvite(true);
    setExtError("");
    try {
      const created = await inviteExternalCreator({
        name: extName,
        handle: extHandle || extName.toLowerCase().replace(/\s+/g, ""),
        email: extEmail,
        platform: extPlatform,
        niche: extNiche || "Lifestyle",
        campaignId: extCampaignId || undefined,
      });
      setCreatedInviteUrl(`https://agaseke.me/invite/${created.inviteCode}`);
      setCreatedSesRef(created.sesMessageId || "");
    } catch (err) {
      setExtError(err instanceof Error ? err.message : "Failed to send invite.");
    } finally {
      setSendingInvite(false);
    }
  };

  const resetExternalModal = () => {
    setExternalOpen(false);
    setExtName("");
    setExtHandle("");
    setExtEmail("");
    setExtNiche("");
    setExtCampaignId("");
    setExtError("");
    setCreatedInviteUrl("");
    setCreatedSesRef("");
    setSendingInvite(false);
  };

  const activeCreator = selectedCreator
    ? state.creators.find((c) => c.id === selectedCreator.id) || selectedCreator
    : null;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, @handle, niche..."
              aria-label="Search creators"
              className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#F5F5F5] p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "active", label: "Working with" },
                { id: "invited", label: "Invited" },
                { id: "available", label: "Discover" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRelFilter(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  relFilter === item.id
                    ? "bg-white text-[#0A0A0A] shadow-xs"
                    : "text-[#525252] hover:text-[#0A0A0A]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as typeof platformFilter)}
            aria-label="Filter by platform"
            className="h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-xs font-medium text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
          >
            <option value="all">All platforms</option>
            <option value="YouTube">YouTube</option>
            <option value="Instagram">Instagram</option>
            <option value="TikTok">TikTok</option>
            <option value="X">X</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setExternalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-[#0A0A0A] bg-white px-4 py-2.5 text-xs font-medium text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors whitespace-nowrap shrink-0 self-start xl:self-auto"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Invite existing creator
        </button>
      </div>

      {/* Directory Table */}
      <div className="rounded-lg border border-[#E5E5E5] bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-[#0A0A0A]">
              {state.account.authMode === "firebase_verified" && firebaseCreatorsCount === 0
                ? "No verified creators in Firestore yet"
                : "No creators match your filter"}
            </p>
            <p className="text-xs text-[#737373]">
              {state.account.authMode === "firebase_verified" && firebaseCreatorsCount === 0
                ? "Verified agaseke.me creators appear here automatically, or invite an existing creator you already work with."
                : "Invite an external creator you already work with to onboard them on agaseke.me."}
            </p>
            {state.account.authMode === "firebase_verified" &&
              firebaseCreatorsCount === 0 &&
              state.account.email.toLowerCase() === "agasekeforcreators@gmail.com" && (
                <button
                  type="button"
                  disabled={syncingCreators}
                  onClick={() => {
                    setSyncingCreators(true);
                    void syncSampleCreatorsToFirestore().finally(() => setSyncingCreators(false));
                  }}
                  className="inline-flex items-center gap-2 rounded-md bg-[#0A0A0A] px-4 py-2 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50"
                >
                  {syncingCreators && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Sync verified creators to Firestore
                </button>
              )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#737373]">
                  <th className="py-3.5 pl-5 pr-4 font-medium">Creator</th>
                  <th className="py-3.5 px-4 font-medium">Focus / Channel</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Followers</th>
                  <th className="py-3.5 px-4 font-medium text-right">Avg. views</th>
                  <th className="py-3.5 px-4 font-medium text-right">Eng. rate</th>
                  <th className="py-3.5 px-4 font-medium text-right">Est. rate</th>
                  <th className="py-3.5 pl-3 pr-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0] text-sm">
                {filtered.map((cr) => (
                  <tr
                    key={cr.id}
                    onClick={() => {
                      setSelectedCreator(cr);
                      setInviteCampaignId(openCampaigns[0]?.id || "");
                    }}
                    className="hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3">
                        <CreatorAvatar
                          name={cr.name}
                          initials={cr.initials}
                          src={cr.avatar}
                        />
                        <div>
                          <p className="font-medium text-[#0A0A0A]">{cr.name}</p>
                          <p className="font-mono text-xs text-[#737373]">
                            @{cr.handle} <span aria-hidden="true">·</span>{" "}
                            {cr.verified ? "Verified" : "Pending signup"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#525252]">
                      {cr.niche} <span aria-hidden="true">·</span> {cr.primaryPlatform}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium">
                      <span
                        className={
                          cr.relationship === "active"
                            ? "text-[#15803D]"
                            : cr.relationship === "invited"
                            ? "text-[#B45309]"
                            : "text-[#525252]"
                        }
                      >
                        {cr.relationship === "active"
                          ? "Active partner"
                          : cr.relationship === "invited"
                          ? "Invited"
                          : "Available"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                      {cr.followers > 0 ? formatNumber(cr.followers) : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                      {cr.avgViews > 0 ? formatNumber(cr.avgViews) : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#0A0A0A]">
                      {cr.engagementRate > 0 ? `${cr.engagementRate.toFixed(1)}%` : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#525252]">
                      {cr.rateRange}
                    </td>
                    <td
                      className="py-3.5 pl-3 pr-5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {cr.inviteCode ? (
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(cr.inviteCode!)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[#0A0A0A] whitespace-nowrap"
                        >
                          {copiedCode === cr.inviteCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy invite
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCreator(cr);
                            setInviteCampaignId(openCampaigns[0]?.id || "");
                          }}
                          className="text-xs font-medium text-[#0A0A0A] hover:text-[var(--brand-primary)] transition-colors whitespace-nowrap"
                        >
                          Invite
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Creator Profile Slide-Over */}
      {activeCreator && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCreator(null);
          }}
        >
          <div className="w-full max-w-md h-full bg-white border-l border-[#E5E5E5] flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <span className="font-mono text-xs text-[#737373]">
                agaseke.me/@{activeCreator.handle}
              </span>
              <button
                type="button"
                onClick={() => setSelectedCreator(null)}
                aria-label="Close creator profile"
                className="p-1.5 text-[#737373] hover:text-[#0A0A0A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              <div className="flex items-center gap-4">
                <CreatorAvatar
                  name={activeCreator.name}
                  initials={activeCreator.initials}
                  src={activeCreator.avatar}
                  size="lg"
                />
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0A0A0A]">
                    {activeCreator.name}
                  </h3>
                  <p className="text-xs text-[#525252] mt-0.5">
                    {activeCreator.niche} <span aria-hidden="true">·</span> {activeCreator.location}
                  </p>
                  <p className="text-xs mt-1 text-[#15803D] font-medium">
                    {activeCreator.verified
                      ? "Verified on agaseke.me"
                      : "External invite pending"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 border border-[#E5E5E5] rounded-md divide-x divide-[#E5E5E5]">
                <div className="p-3">
                  <p className="text-[11px] text-[#737373]">Followers</p>
                  <p className="font-mono text-base font-medium tabular-nums mt-0.5">
                    {activeCreator.followers > 0 ? formatNumber(activeCreator.followers) : "—"}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#737373]">Avg. views</p>
                  <p className="font-mono text-base font-medium tabular-nums mt-0.5">
                    {activeCreator.avgViews > 0 ? formatNumber(activeCreator.avgViews) : "—"}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#737373]">Eng. rate</p>
                  <p className="font-mono text-base font-medium tabular-nums mt-0.5">
                    {activeCreator.engagementRate > 0
                      ? `${activeCreator.engagementRate.toFixed(1)}%`
                      : "—"}
                  </p>
                </div>
              </div>

              <dl className="space-y-3 text-sm border-y border-[#F0F0F0] py-5">
                <div className="flex justify-between">
                  <dt className="text-[#737373]">Primary platform</dt>
                  <dd className="font-medium text-[#0A0A0A]">{activeCreator.primaryPlatform}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#737373]">Audience core age</dt>
                  <dd className="font-mono text-xs text-[#0A0A0A] tabular-nums">
                    {activeCreator.audienceAgeSplit}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#737373]">Top cities</dt>
                  <dd className="text-right text-xs text-[#0A0A0A]">
                    {activeCreator.audienceTopCities.join(" · ")}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#737373]">Total link clicks</dt>
                  <dd className="font-mono text-xs text-[#0A0A0A] tabular-nums">
                    {formatExact(activeCreator.totalClicksGenerated)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#737373]">Typical rate</dt>
                  <dd className="font-mono text-xs text-[#0A0A0A] tabular-nums">
                    {activeCreator.rateRange}
                  </dd>
                </div>
              </dl>

              {/* Invite to Campaign */}
              <div className="space-y-3">
                <label
                  htmlFor="invite-cmp-select"
                  className="block text-xs font-medium text-[#0A0A0A]"
                >
                  Invite to campaign (auto-issues unique tracking link)
                </label>
                <select
                  id="invite-cmp-select"
                  value={inviteCampaignId}
                  onChange={(e) => setInviteCampaignId(e.target.value)}
                  className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  {openCampaigns.length === 0 && <option value="">No open campaigns</option>}
                  {openCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.type})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!inviteCampaignId}
                  onClick={() => {
                    if (!inviteCampaignId) return;
                    inviteCreatorToCampaign(activeCreator.id, inviteCampaignId);
                  }}
                  className="w-full h-10 rounded-md bg-[var(--brand-primary)] text-sm font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-40 transition-colors"
                >
                  Send campaign invite
                </button>
              </div>

              {/* Active Tracking Links for this creator */}
              {(() => {
                const creatorLinks = state.trackingLinks.filter(
                  (l) => l.creatorId === activeCreator.id
                );
                if (creatorLinks.length === 0) return null;
                return (
                  <div className="space-y-2.5 pt-2">
                    <h4 className="text-xs font-medium text-[#737373]">Assigned unique links</h4>
                    <ul className="divide-y divide-[#F0F0F0] border-t border-[#F0F0F0]">
                      {creatorLinks.map((lnk) => (
                        <li key={lnk.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-xs text-[#0A0A0A] truncate">
                              {lnk.shortUrl.replace("https://", "")}
                            </p>
                            <p className="font-mono text-[11px] text-[#737373] tabular-nums">
                              {formatExact(lnk.clicks)} clicks · {lnk.conversions} conv.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(lnk.shortUrl).catch(() => {});
                              notify("Copied tracking link.");
                            }}
                            className="p-1.5 text-[#737373] hover:text-[#0A0A0A]"
                            aria-label="Copy tracking link"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Invite External Creator Modal */}
      {externalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetExternalModal();
          }}
        >
          <div className="w-full max-w-md rounded-lg border border-[#E5E5E5] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                  Invite creator you work with
                </h3>
                <p className="text-xs text-[#737373] mt-0.5">
                  Sends a branded email from{" "}
                  <span className="font-mono text-[#0A0A0A]">
                    {state.account.username}@brands.agaseke.me
                  </span>{" "}
                  with your brand kit.
                </p>
              </div>
              <button
                type="button"
                onClick={resetExternalModal}
                aria-label="Close invite modal"
                className="p-1 text-[#737373] hover:text-[#0A0A0A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdInviteUrl ? (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-[#0A0A0A]">
                  {createdSesRef && !createdSesRef.startsWith("local-ses-") ? (
                    <>
                      Branded email dispatched from{" "}
                      <span className="font-mono text-xs">
                        {state.account.username}@brands.agaseke.me
                      </span>{" "}
                      to <span className="font-medium">{extName}</span> (
                      <span className="font-mono text-xs text-[#737373]">{createdSesRef}</span>).
                    </>
                  ) : (
                    <>
                      Invite created for <span className="font-medium">{extName}</span>. Share their
                      direct onboarding link on agaseke.me:
                    </>
                  )}
                </p>
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#E5E5E5] bg-[#FAFAFA] px-3 py-2.5">
                  <span className="font-mono text-xs text-[#0A0A0A] truncate">
                    {createdInviteUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(createdInviteUrl).catch(() => {});
                      notify("Copied invite link.");
                    }}
                    className="text-xs font-medium text-[var(--brand-primary)] shrink-0"
                  >
                    Copy
                  </button>
                </div>
                <button
                  type="button"
                  onClick={resetExternalModal}
                  className="w-full h-10 rounded-md bg-[#0A0A0A] text-sm font-medium text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleExternalSubmit} className="mt-5 space-y-3.5" noValidate>
                <div>
                  <label htmlFor="ext-name" className="block text-xs font-medium text-[#0A0A0A] mb-1">
                    Full name
                  </label>
                  <input
                    id="ext-name"
                    type="text"
                    required
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    placeholder="Grace Mukeshimana"
                    className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="ext-handle"
                      className="block text-xs font-medium text-[#0A0A0A] mb-1"
                    >
                      Social handle
                    </label>
                    <input
                      id="ext-handle"
                      type="text"
                      value={extHandle}
                      onChange={(e) => setExtHandle(e.target.value)}
                      placeholder="@gracecreates"
                      className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 font-mono text-xs focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ext-plat"
                      className="block text-xs font-medium text-[#0A0A0A] mb-1"
                    >
                      Main platform
                    </label>
                    <select
                      id="ext-plat"
                      value={extPlatform}
                      onChange={(e) =>
                        setExtPlatform(e.target.value as Creator["primaryPlatform"])
                      }
                      className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2.5 text-sm focus:border-[#0A0A0A] focus:outline-none"
                    >
                      <option>Instagram</option>
                      <option>TikTok</option>
                      <option>YouTube</option>
                      <option>X</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="ext-email"
                    className="block text-xs font-medium text-[#0A0A0A] mb-1"
                  >
                    Email address
                  </label>
                  <input
                    id="ext-email"
                    type="email"
                    required
                    value={extEmail}
                    onChange={(e) => setExtEmail(e.target.value)}
                    placeholder="grace@example.com"
                    className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="ext-niche"
                      className="block text-xs font-medium text-[#0A0A0A] mb-1"
                    >
                      Niche
                    </label>
                    <input
                      id="ext-niche"
                      type="text"
                      value={extNiche}
                      onChange={(e) => setExtNiche(e.target.value)}
                      placeholder="Food & Travel"
                      className="w-full h-10 rounded-md border border-[#E5E5E5] px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ext-cmp"
                      className="block text-xs font-medium text-[#0A0A0A] mb-1"
                    >
                      Attach campaign
                    </label>
                    <select
                      id="ext-cmp"
                      value={extCampaignId}
                      onChange={(e) => setExtCampaignId(e.target.value)}
                      className="w-full h-10 rounded-md border border-[#E5E5E5] bg-white px-2 text-xs focus:border-[#0A0A0A] focus:outline-none"
                    >
                      <option value="">Optional</option>
                      {openCampaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {extError && (
                  <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                    {extError}
                  </p>
                )}

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetExternalModal}
                    className="h-9 px-3 text-xs font-medium text-[#525252]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sendingInvite}
                    className="h-9 rounded-md bg-[var(--brand-primary)] px-4 text-xs font-medium text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 transition-colors inline-flex items-center gap-1.5"
                  >
                    {sendingInvite && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {sendingInvite ? "Sending..." : "Send invite"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
