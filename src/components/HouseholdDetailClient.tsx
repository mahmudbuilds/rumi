"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { motion } from "motion/react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bank,
  Check,
  CheckCircle,
  Copy,
  HouseLine,
  Key,
  Lightning,
  LockKey,
  MapPin,
  Plus,
  QrCode,
  Trash,
  UserPlus,
  UsersThree,
  WarningCircle,
  WhatsappLogo,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { copyTextSafely } from "@/lib/clipboard";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import {
  useConvexConfigured,
  useConvexViewerSession,
} from "./ConvexClientProvider";
import { PotQrModal } from "./PotQrModal";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const subscribeNoop = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "";

type StatusFilter = "all" | "collecting" | "fulfilled" | "refunded" | "archived";

export function HouseholdDetailClient({ slug }: { slug: string }) {
  const convexConfigured = useConvexConfigured();
  if (!convexConfigured) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 text-center">
        <h1 className="font-display text-2xl font-bold text-[#191C1F]">
          Household unavailable
        </h1>
        <p className="mt-2 text-sm text-[#656B72]">
          Connect Convex to view live household records.
        </p>
      </div>
    );
  }
  return <HouseholdDetailContent slug={slug} />;
}

function HouseholdDetailContent({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const createdParam = searchParams.get("created") === "1";
  const inviteParam = searchParams.get("invite")?.trim().toUpperCase() ?? "";
  const { isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const { viewerToken, isSessionReady } = useConvexViewerSession();

  const data = useQuery(
    api.households.getBySlug,
    isSessionReady
      ? { slug, ...(viewerToken ? { viewerToken } : {}) }
      : "skip",
  );

  const origin = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin,
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState(inviteParam);
  const [joining, setJoining] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [savingMember, setSavingMember] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [deletingHousehold, setDeletingHousehold] = useState(false);
  const [confirmDeleteHousehold, setConfirmDeleteHousehold] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const signedInEmail =
    user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? "";

  const copyText = async (label: string, text: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const archivedPotsCount = useMemo(() => {
    if (!data || !data.isMember) return 0;
    return data.pots.filter((p) => p.archivedAt !== undefined).length;
  }, [data]);

  const filteredPots = useMemo(() => {
    if (!data || !data.isMember) return [];
    if (statusFilter === "archived") {
      return data.pots.filter((p) => p.archivedAt !== undefined);
    }
    const active = data.pots.filter((p) => p.archivedAt === undefined);
    if (statusFilter === "all") return active;
    return active.filter((p) => p.status === statusFilter);
  }, [data, statusFilter]);

  if (data === undefined) {
    return (
      <div className="min-h-[100dvh] bg-[#F5F6F8] px-4 pt-24 sm:px-6 sm:pt-28">
        <div className="mx-auto max-w-4xl">
          <div className="rumi-surface h-64 animate-pulse p-8" />
        </div>
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 text-center">
        <h1 className="font-display text-3xl font-bold text-[#191C1F]">
          Household not found
        </h1>
        <p className="mt-2 text-sm text-[#656B72]">
          This household invite link may be invalid or removed.
        </p>
        <Link href="/households" className="rumi-pill-dark mt-6 px-6 py-3 text-sm">
          <ArrowLeft size={15} weight="bold" />
          <span>Back to Households</span>
        </Link>
      </div>
    );
  }

  // Non-member / signed-out invite gate: never exposes inviteCode, roster PII, metrics, or tokens
  if (!data.isMember) {
    const { preview } = data;
    const redirectPath = inviteParam
      ? `/households/${preview.slug}?invite=${encodeURIComponent(inviteParam)}`
      : `/households/${preview.slug}`;

    const handleJoin = async (e: React.FormEvent) => {
      e.preventDefault();
      setActionError(null);
      setActionSuccess(null);
      const codeToUse = (joinCodeInput || inviteParam).trim().toUpperCase();
      if (codeToUse.length < 4) {
        setActionError("Enter the household invite code from your flatmate.");
        return;
      }
      setJoining(true);
      try {
        const res = await fetch("/api/households/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: preview.slug,
            inviteCode: codeToUse,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setActionError(json.error || "Could not join household.");
        } else {
          setActionSuccess(`Welcome to ${preview.name}!`);
        }
      } catch {
        setActionError("Network error while joining household.");
      } finally {
        setJoining(false);
      }
    };

    return (
      <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-28 sm:pt-28">
        <div className="mx-auto max-w-xl px-4 sm:px-6">
          <Link
            href="/households"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#191C1F] transition hover:border-black/30"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>All Households</span>
          </Link>

          <section className="rumi-surface mt-5 p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#191C1F] text-white">
                <HouseLine size={24} weight="fill" />
              </span>
              <div className="min-w-0">
                <h1 className="font-display truncate text-2xl font-bold tracking-[-0.03em] text-[#191C1F]">
                  {preview.name}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#656B72]">
                  {preview.area && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} weight="bold" />
                      {preview.area}
                    </span>
                  )}
                  <span>
                    {preview.memberCount}{" "}
                    {preview.memberCount === 1 ? "roommate" : "roommates"}
                  </span>
                  <span>· Admin: {preview.creatorName}</span>
                </div>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#525860]">
              Household details, member contacts, and prepaid meter tokens are
              private to verified roommates.{" "}
              {isSignedIn
                ? "Enter the invite code shared by your flat admin to join."
                : "Sign in or create a free rumi account to join with your invite code."}
            </p>

            {actionError && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {actionSuccess && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#E7F7EE] px-4 py-3 text-xs font-medium text-[#0B7A43]">
                <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{actionSuccess}</span>
              </div>
            )}

            {!isSignedIn ? (
              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href={`/sign-up?redirect_url=${encodeURIComponent(redirectPath)}`}
                  className="rumi-pill-dark w-full px-6 py-3 text-sm sm:w-auto"
                >
                  <LockKey size={15} weight="fill" />
                  <span>Create account to join</span>
                </Link>
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(redirectPath)}`}
                  className="rumi-pill-outline w-full px-6 py-3 text-sm sm:w-auto"
                >
                  <span>Log in</span>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="mt-6 space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="household-invite-code"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#191C1F]"
                  >
                    <Key size={13} weight="bold" />
                    <span>Household invite code</span>
                  </label>
                  <input
                    id="household-invite-code"
                    type="text"
                    required
                    maxLength={12}
                    value={joinCodeInput}
                    onChange={(e) =>
                      setJoinCodeInput(e.target.value.toUpperCase())
                    }
                    placeholder="Enter invite code (e.g. RM4K9P2X)"
                    className="rumi-input font-mono text-sm font-bold uppercase tracking-widest"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining || joinCodeInput.trim().length < 4}
                  className="rumi-pill-dark w-full px-6 py-3 text-sm"
                >
                  <UserPlus size={16} weight="bold" />
                  <span>{joining ? "Joining..." : `Join ${preview.name}`}</span>
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    );
  }

  const { household, members, pots, metrics, isAdmin } = data;

  const invitePath = `/households/${household.slug}?invite=${household.inviteCode}`;
  const inviteUrl = origin ? `${origin}${invitePath}` : invitePath;

  const whatsappText = encodeURIComponent(
    `Join our household "${household.name}" on rumi to split electricity, Wi-Fi, and house bills together! Invite code: ${household.inviteCode} — Link: ${inviteUrl}`,
  );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setSavingMember(true);
    try {
      const res = await fetch(`/api/households/${household.slug}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          name: memberName,
          email: memberEmail || undefined,
          phone: memberPhone || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not add roommate.");
      } else {
        setActionSuccess(`${memberName.trim()} added to ${household.name}.`);
        setMemberName("");
        setMemberEmail("");
        setMemberPhone("");
        setAddOpen(false);
      }
    } catch {
      setActionError("Network error while adding roommate.");
    } finally {
      setSavingMember(false);
    }
  };

  const handleRemoveMember = async (
    memberId: Id<"householdMembers">,
    name: string,
  ) => {
    setActionError(null);
    setActionSuccess(null);
    setRemovingId(memberId);
    try {
      const res = await fetch(`/api/households/${household.slug}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", memberId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not remove member.");
      } else {
        setActionSuccess(`Removed ${name} from ${household.name}.`);
      }
    } catch {
      setActionError("Network error while removing member.");
    } finally {
      setRemovingId(null);
    }
  };

  const blockingPots = pots.filter(
    (p) =>
      p.status === "fulfilling" ||
      p.status === "refunding" ||
      (p.status === "collecting" && p.collectedAmount > 0),
  );

  const handleDeleteHousehold = async () => {
    setActionError(null);
    setActionSuccess(null);
    setDeletingHousehold(true);
    try {
      const res = await fetch(`/api/households/${household.slug}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not delete household.");
        setConfirmDeleteHousehold(false);
      } else {
        router.push("/households");
      }
    } catch {
      setActionError("Network error while deleting household.");
      setConfirmDeleteHousehold(false);
    } finally {
      setDeletingHousehold(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-28 sm:pt-28">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/households"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#191C1F] transition hover:border-black/30"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>All Households</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs"
            >
              <QrCode size={14} weight="bold" />
              <span>QR Invite</span>
            </button>
            <button
              type="button"
              onClick={() => void copyText("invite", inviteUrl)}
              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs"
            >
              {copiedKey === "invite" ? (
                <Check size={14} weight="bold" className="text-[#0B7A43]" />
              ) : (
                <Copy size={14} weight="bold" />
              )}
              <span>
                {copiedKey === "invite" ? "Link Copied" : "Copy Invite"}
              </span>
            </button>
            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rumi-pill-dark min-h-[38px] px-3.5 py-2 text-xs"
            >
              <WhatsappLogo size={14} weight="fill" />
              <span>Invite</span>
            </a>
          </div>
        </div>

        {createdParam && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span>
              Household created! Share invite code{" "}
              <strong className="font-mono">{household.inviteCode}</strong> or
              the WhatsApp invite link with your roommates.
            </span>
          </div>
        )}

        {actionError && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
            <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#E7F7EE] px-4 py-3 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Household Financial Dashboard Hero */}
        <section className="mt-5 overflow-hidden rounded-[24px] bg-[#191C1F] p-5 text-white shadow-xl sm:mt-6 sm:rounded-[28px] sm:p-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-white">
                  <HouseLine size={13} weight="fill" className="text-[#6EB7FF]" />
                  <span>Household Dashboard</span>
                </span>
                <button
                  type="button"
                  onClick={() => void copyText("code", household.inviteCode)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-mono text-[11px] font-semibold text-white/90 hover:bg-white/20"
                >
                  <span>CODE: {household.inviteCode}</span>
                  {copiedKey === "code" ? (
                    <Check size={11} weight="bold" className="text-emerald-400" />
                  ) : (
                    <Copy size={11} weight="bold" />
                  )}
                </button>
              </div>

              <h1 className="font-display mt-3.5 break-words text-2xl font-bold leading-tight tracking-[-0.03em] text-white sm:text-4xl">
                {household.name}
              </h1>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
                {household.area && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} weight="bold" />
                    {household.area}
                  </span>
                )}
                <span>
                  {members.length}{" "}
                  {members.length === 1 ? "roommate" : "roommates"}
                </span>
                <span>· Admin: {household.creatorName}</span>
              </div>
            </div>

            <Link
              href={`/create?household=${encodeURIComponent(household.slug)}`}
              className="rumi-pill-light shrink-0 px-5 py-2.5 text-sm"
            >
              <Plus size={15} weight="bold" />
              <span>New Household Bill</span>
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <div className="text-[11px] text-white/55">Total Pooled</div>
              <div className="font-display tabular-nums mt-1 text-lg font-bold text-white sm:text-xl">
                {formatNgn(metrics.totalPooled)}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <div className="text-[11px] text-white/55">Outstanding</div>
              <div className="font-display tabular-nums mt-1 text-lg font-bold text-amber-300 sm:text-xl">
                {formatNgn(metrics.totalOutstanding)}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <div className="text-[11px] text-white/55">Active Bills</div>
              <div className="font-display tabular-nums mt-1 text-lg font-bold text-[#6EB7FF] sm:text-xl">
                {metrics.collectingCount}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <div className="text-[11px] text-white/55">Settled Bills</div>
              <div className="font-display tabular-nums mt-1 text-lg font-bold text-emerald-300 sm:text-xl">
                {metrics.fulfilledCount}
              </div>
            </div>
          </div>
        </section>

        {/* Roommates Roster Section */}
        <section className="rumi-surface mt-5 overflow-hidden sm:mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-display text-base font-bold text-[#191C1F]">
                Household Roommates ({members.length})
              </h2>
              <p className="text-xs text-[#656B72]">
                Saved members auto-populate whenever you launch a new bill for{" "}
                {household.name}.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAddOpen((prev) => !prev)}
                className="rumi-pill-outline min-h-[38px] px-3.5 py-1.5 text-xs"
              >
                <UserPlus size={14} weight="bold" />
                <span>{addOpen ? "Close" : "Add Roommate"}</span>
              </button>
            )}
          </div>

          {addOpen && isAdmin && (
            <form
              onSubmit={handleAddMember}
              className="border-b border-black/[0.06] bg-[#F9FAFB] px-5 py-4 sm:px-6"
            >
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Roommate name *"
                  className="rumi-input min-h-[42px] bg-white py-2 text-xs"
                />
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="rumi-input min-h-[42px] bg-white py-2 text-xs"
                />
                <input
                  type="tel"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  placeholder="WhatsApp / Phone (optional)"
                  className="rumi-input min-h-[42px] bg-white py-2 text-xs"
                />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rumi-pill-outline min-h-[36px] px-4 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="rumi-pill-dark min-h-[36px] px-4 py-1.5 text-xs"
                >
                  {savingMember ? "Adding..." : "Save Member"}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-black/[0.06]">
            {members.map((m) => {
              const isMe =
                (Boolean(userId) && m.userId === userId) ||
                (Boolean(signedInEmail) &&
                  m.email?.toLowerCase() === signedInEmail);
              const canRemove =
                (isAdmin && m.role !== "admin") || (isMe && m.role !== "admin");

              return (
                <div
                  key={m._id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] font-display text-xs font-bold text-[#191C1F]">
                      {m.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-display text-sm font-bold text-[#191C1F]">
                          {m.name}
                        </span>
                        {isMe && (
                          <span className="rounded-full bg-[#191C1F] px-2 py-0.5 text-[10px] font-semibold text-white">
                            You
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            m.role === "admin"
                              ? "bg-[#E8F3FF] text-[#0075EB]"
                              : "bg-[#F5F6F8] text-[#656B72]"
                          }`}
                        >
                          {m.role}
                        </span>
                        {m.userId ? (
                          <span className="rounded-full bg-[#E7F7EE] px-2 py-0.5 text-[10px] font-semibold text-[#0B7A43]">
                            Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#FFF5DF] px-2 py-0.5 text-[10px] font-semibold text-[#9A5B00]">
                            Invited
                          </span>
                        )}
                      </div>
                      {(m.email || m.phone) && (
                        <div className="mt-0.5 truncate text-xs text-[#656B72]">
                          {[m.email, m.phone].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </div>
                  </div>

                  {canRemove && (
                    <button
                      type="button"
                      disabled={removingId === m._id}
                      onClick={() => void handleRemoveMember(m._id, m.name)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-[#656B72] hover:bg-[#FDECEC] hover:text-[#B42318]"
                    >
                      <Trash size={13} weight="bold" />
                      <span>{isMe ? "Leave" : "Remove"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Household Expense History */}
        <section className="rumi-surface mt-5 p-5 sm:mt-6 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#191C1F]">
                Household Expense History ({pots.length})
              </h2>
              <p className="text-xs text-[#656B72]">
                Every shared utility, Wi-Fi, rent, and gas bill created under{" "}
                {household.name}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "collecting", label: "Collecting" },
                  { id: "fulfilled", label: "Fulfilled" },
                  { id: "refunded", label: "Refunded" },
                  ...(archivedPotsCount > 0
                    ? [
                        {
                          id: "archived" as const,
                          label: `Archived (${archivedPotsCount})`,
                        },
                      ]
                    : []),
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[32px] rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === tab.id
                      ? "bg-[#191C1F] text-white"
                      : "bg-[#F5F6F8] text-[#656B72] hover:text-[#191C1F]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredPots.length === 0 ? (
            <div className="mt-5 rounded-2xl bg-[#F5F6F8] p-8 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#191C1F]">
                <UsersThree size={20} weight="bold" />
              </div>
              <p className="mt-3 font-display text-sm font-bold text-[#191C1F]">
                {pots.length === 0
                  ? "No shared bills in this household yet"
                  : "No bills match this status filter"}
              </p>
              <p className="mt-1 text-xs text-[#656B72]">
                Launch an electricity, shared Wi-Fi, or house bill and your{" "}
                {members.length} roommates will be pre-filled automatically.
              </p>
              <Link
                href={`/create?household=${encodeURIComponent(household.slug)}`}
                className="rumi-pill-dark mt-4 px-5 py-2.5 text-xs"
              >
                <Plus size={14} weight="bold" />
                <span>Start Household Bill</span>
              </Link>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {filteredPots.map((pot) => {
                const pct = Math.min(
                  100,
                  Math.round((pot.collectedAmount / pot.targetAmount) * 100),
                );
                return (
                  <Link
                    key={pot._id}
                    href={`/pot/${pot.slug}`}
                    className="block rounded-2xl border border-black/[0.06] bg-[#F5F6F8] p-4 transition hover:border-black/20 hover:bg-white"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold capitalize text-[#191C1F]">
                            {pot.category === "electricity" ? (
                              <Lightning
                                size={11}
                                weight="fill"
                                className="text-[#0075EB]"
                              />
                            ) : pot.category === "data" ? (
                              <WifiHigh
                                size={11}
                                weight="bold"
                                className="text-[#9A5B00]"
                              />
                            ) : (
                              <Bank
                                size={11}
                                weight="bold"
                                className="text-[#0B7A43]"
                              />
                            )}
                            <span>{pot.category}</span>
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize ${
                              pot.status === "fulfilled"
                                ? "bg-[#E7F7EE] text-[#0B7A43]"
                                : pot.status === "refunded" ||
                                    pot.status === "failed"
                                  ? "bg-[#FDECEC] text-[#B42318]"
                                  : "bg-white text-[#191C1F]"
                            }`}
                          >
                            {pot.status}
                          </span>
                          {pot.archivedAt !== undefined && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#525860]">
                              <Archive size={11} weight="bold" />
                              <span>Archived</span>
                            </span>
                          )}
                        </div>
                        <div className="font-display mt-2 truncate text-base font-bold text-[#191C1F]">
                          {pot.title}
                        </div>
                        <div className="mt-0.5 text-xs text-[#656B72]">
                          {pot.paidCount}/{pot.totalContributors} paid ·{" "}
                          {formatRelativeTime(pot.createdAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-right">
                        <div>
                          <div className="font-display tabular-nums text-base font-bold text-[#191C1F]">
                            {formatNgn(pot.collectedAmount)}
                          </div>
                          <div className="font-mono text-[11px] text-[#656B72]">
                            of {formatNgn(pot.targetAmount)}
                          </div>
                        </div>
                        <ArrowRight size={15} weight="bold" className="text-[#656B72]" />
                      </div>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                      <motion.div
                        initial={false}
                        animate={{ scaleX: pct / 100 }}
                        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                        className={`h-full w-full origin-left rounded-full ${
                          pot.status === "fulfilled"
                            ? "bg-[#0B7A43]"
                            : pot.status === "refunded"
                              ? "bg-[#B42318]"
                              : "bg-[#191C1F]"
                        }`}
                      />
                    </div>

                    {pot.token && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[#E7F7EE] px-3 py-1 font-mono text-[11px] font-semibold text-[#0B7A43]">
                        <Lightning size={12} weight="fill" />
                        <span>Token: {pot.token}</span>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Household Admin Controls */}
        {isAdmin && (
          <section className="rumi-surface mt-5 p-5 sm:mt-6 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#191C1F]">
                  Delete household
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#656B72]">
                  {blockingPots.length > 0
                    ? `Finish or refund ${blockingPots.length} active funded ${
                        blockingPots.length === 1 ? "bill" : "bills"
                      } before deleting this household.`
                    : "Removes this household, disables its invite code, and detaches members. All past bills, prepaid meter tokens, and receipts stay safely preserved."}
                </p>
              </div>

              <div className="shrink-0">
                {confirmDeleteHousehold ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingHousehold || blockingPots.length > 0}
                      onClick={() => void handleDeleteHousehold()}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#B42318] px-5 py-2 text-xs font-semibold text-white transition active:scale-[0.97] disabled:opacity-40"
                    >
                      <Trash size={14} weight="bold" />
                      <span>
                        {deletingHousehold ? "Deleting..." : "Confirm Delete"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingHousehold}
                      onClick={() => setConfirmDeleteHousehold(false)}
                      className="rumi-pill-outline min-h-[42px] px-4 py-2 text-xs"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={deletingHousehold || blockingPots.length > 0}
                    onClick={() => setConfirmDeleteHousehold(true)}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full bg-[#FDECEC] px-5 py-2 text-xs font-semibold text-[#B42318] transition active:scale-[0.97] disabled:opacity-40 sm:w-auto [@media(hover:hover)]:hover:bg-[#FAD4D4]"
                  >
                    <Trash size={14} weight="bold" />
                    <span>Delete Household</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
      </div>

      <PotQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        shareUrl={inviteUrl}
        potTitle={household.name}
        potSlug={`household-${household.slug}`}
        heading="Scan to join household"
        subheading="Roommates scan to join your flat roster"
        metaLabel={`Invite Code: ${household.inviteCode}`}
        whatsappHref={`https://wa.me/?text=${whatsappText}`}
      />
    </div>
  );
}
