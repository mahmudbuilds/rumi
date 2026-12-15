"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Bank,
  BellRinging,
  Check,
  CheckCircle,
  Copy,
  HouseLine,
  Lightning,
  LockKey,
  MapPin,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkle,
  UsersThree,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function CategoryPill({
  category,
}: {
  category: "electricity" | "data" | "payout";
}) {
  if (category === "electricity") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3FF] px-3 py-1 text-[11px] font-semibold text-[#0075EB]">
        <Lightning size={12} weight="fill" />
        <span>Electricity</span>
      </span>
    );
  }
  if (category === "data") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5DF] px-3 py-1 text-[11px] font-semibold text-[#9A5B00]">
        <WifiHigh size={12} weight="bold" />
        <span>Shared Data</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F7EE] px-3 py-1 text-[11px] font-semibold text-[#0B7A43]">
      <Bank size={12} weight="bold" />
      <span>House Bills</span>
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    collecting: "bg-[#F5F6F8] text-[#191C1F]",
    fulfilling: "bg-[#E8F3FF] text-[#0075EB]",
    fulfilled: "bg-[#E7F7EE] text-[#0B7A43]",
    refunding: "bg-[#FDECEC] text-[#B42318]",
    refunded: "bg-[#FDECEC] text-[#B42318]",
    failed: "bg-[#FDECEC] text-[#B42318]",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
        styles[status] ?? "bg-[#F5F6F8] text-[#525860]"
      }`}
    >
      {status}
    </span>
  );
}

function DashboardLiveData({
  firstName,
  email,
  userId,
}: {
  firstName: string;
  email: string;
  userId: string;
}) {
  const pots = useQuery(api.pots.listRecent, { limit: 40 });
  const recentAudit = useQuery(api.audit.listRecent, { limit: 6 });
  const households = useQuery(api.households.listForUser, {
    userId,
    email: email || undefined,
  });
  const pendingShares = useQuery(api.pots.listPendingForUser, {
    userId,
    email: email || undefined,
  });
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const { myPots, otherPots, metrics } = useMemo(() => {
    if (!pots) {
      return {
        myPots: [],
        otherPots: [],
        metrics: { myPooled: 0, activeCount: 0, fulfilledCount: 0, totalPots: 0 },
      };
    }

    const isMine = ({
      pot,
      participantUserIds,
    }: (typeof pots)[number]) =>
      (Boolean(userId) && pot.creatorUserId === userId) ||
      (Boolean(email) && pot.creatorEmail.toLowerCase() === email.toLowerCase()) ||
      (Boolean(userId) && participantUserIds.includes(userId));

    const mine = pots.filter(isMine);
    const others = pots.filter((item) => !isMine(item));

    const sourceForMetrics = mine.length > 0 ? mine : pots;
    const myPooled = sourceForMetrics.reduce(
      (sum, { pot }) => sum + pot.collectedAmount,
      0,
    );
    const activeCount = sourceForMetrics.filter(
      ({ pot }) => pot.status === "collecting",
    ).length;
    const fulfilledCount = sourceForMetrics.filter(
      ({ pot }) => pot.status === "fulfilled",
    ).length;

    return {
      myPots: mine,
      otherPots: others.slice(0, 6),
      metrics: {
        myPooled,
        activeCount,
        fulfilledCount,
        totalPots: pots.length,
      },
    };
  }, [pots, email, userId]);

  const copyPotLink = async (slug: string) => {
    const url = `${window.location.origin}/pot/${slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Hero Summary Balance Card */}
      <section className="relative overflow-hidden rounded-[26px] bg-[#191C1F] p-6 text-white shadow-[0_20px_50px_rgba(25,28,31,0.18)] sm:rounded-[30px] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(55% 60% at 95% 0%, rgba(0, 117, 235, 0.24) 0%, rgba(0, 117, 235, 0) 70%)",
          }}
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="min-w-0">
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/85">
              <ShieldCheck size={13} weight="fill" className="shrink-0 text-emerald-400" />
              <span className="truncate">Welcome back, {firstName}</span>
            </div>
            <div className="mt-4 text-xs font-medium text-white/60">
              {myPots.length > 0 ? "Total pooled in your pots" : "Total pooled across all pots"}
            </div>
            <div className="font-display tabular-nums mt-1 break-words text-[34px] font-bold leading-tight tracking-[-0.04em] text-white sm:text-5xl">
              {pots ? formatNgn(metrics.myPooled) : "—"}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/70">
              <span>
                <strong className="font-semibold text-white">
                  {pots ? metrics.activeCount : "—"}
                </strong>{" "}
                collecting
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-emerald-400">
                  {pots ? metrics.fulfilledCount : "—"}
                </strong>{" "}
                auto-settled
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-white">
                  {pots ? metrics.totalPots : "—"}
                </strong>{" "}
                total pots
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/create" className="rumi-pill-light px-5 py-2.5 text-sm">
              <Plus size={15} weight="bold" />
              <span>Start a Pot</span>
            </Link>
            <Link
              href="/pots"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-5 py-2.5 font-display text-sm font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.97] [@media(hover:hover)]:hover:bg-white/15"
            >
              <span>Browse Pots</span>
              <ArrowRight size={14} weight="bold" />
            </Link>
          </div>
        </div>
      </section>

      {/* Pending Shares & Payment Reminders Banner */}
      {pendingShares && pendingShares.length > 0 && (
        <section className="rounded-[22px] border border-[#9A5B00]/20 bg-[#FFF8E7] p-4 sm:rounded-[24px] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#9A5B00] text-white">
                <BellRinging size={18} weight="fill" />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-[#191C1F] sm:text-base">
                  Outstanding shares &amp; reminders ({pendingShares.length})
                </h2>
                <p className="text-xs text-[#6B4A12]">
                  Clear your pending roommate contributions so your flat bills
                  settle on time.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {pendingShares.slice(0, 4).map((item) => (
              <div
                key={item.contributionId}
                className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:px-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-sm font-bold text-[#191C1F]">
                      {item.potTitle}
                    </span>
                    {item.householdName && (
                      <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 text-[10px] font-semibold text-[#525860]">
                        {item.householdName}
                      </span>
                    )}
                    {item.reminderCount > 0 && (
                      <span className="rounded-full bg-[#FFF5DF] px-2 py-0.5 text-[10px] font-semibold text-[#9A5B00]">
                        Reminded{" "}
                        {item.lastRemindedAt
                          ? formatRelativeTime(item.lastRemindedAt)
                          : `${item.reminderCount}x`}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#656B72]">
                    {item.latestReminderSender
                      ? `${item.latestReminderSender} sent a reminder · Share due`
                      : `Organized by ${item.organizerName}`}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:shrink-0">
                  <span className="font-display tabular-nums text-sm font-bold text-[#191C1F]">
                    {formatNgn(item.expectedAmount)}
                  </span>
                  <Link
                    href={`/pot/${item.potSlug}`}
                    className="rumi-pill-dark min-h-[38px] px-4 py-1.5 text-xs"
                  >
                    <span>Pay Share</span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Split Launchers */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#191C1F] sm:text-base">
            Quick start a split
          </h2>
          <Link
            href="/create"
            className="text-xs font-semibold text-[#0075EB] hover:underline"
          >
            Custom pot
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[
            {
              href: "/create?category=electricity",
              title: "Prepaid Light",
              sub: "Auto 20-digit token",
              icon: Lightning,
              iconClass: "bg-[#E8F3FF] text-[#0075EB]",
            },
            {
              href: "/create?category=data",
              title: "Shared Wi-Fi",
              sub: "Shared MiFi bundle",
              icon: WifiHigh,
              iconClass: "bg-[#FFF5DF] text-[#9A5B00]",
            },
            {
              href: "/create?category=payout",
              title: "House Bills",
              sub: "Rent, gas & repairs",
              icon: Bank,
              iconClass: "bg-[#E7F7EE] text-[#0B7A43]",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="rumi-surface flex min-w-0 flex-col justify-between p-3 transition-[transform,border-color] duration-200 ease-[var(--rumi-ease)] active:scale-[0.97] sm:p-5 [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:border-black/20"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-2xl sm:h-10 sm:w-10 ${item.iconClass}`}
                >
                  <Icon size={20} weight="fill" />
                </span>
                <div className="mt-3 min-w-0 sm:mt-3.5">
                  <div className="font-display break-words text-xs font-bold leading-tight text-[#191C1F] sm:text-sm">
                    {item.title}
                  </div>
                  <div className="mt-0.5 hidden text-xs text-[#656B72] sm:block">
                    {item.sub}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Your Households Strip */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#191C1F] sm:text-lg">
              Your households
            </h2>
            <p className="text-xs text-[#656B72]">
              Saved flats with shared rosters, invite codes, and household bill
              history.
            </p>
          </div>
          <Link
            href="/households"
            className="text-xs font-semibold text-[#0075EB] hover:underline"
          >
            {households && households.length > 0 ? "Manage all" : "Create or join"}
          </Link>
        </div>

        {!households ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-[20px] bg-white sm:rounded-[24px]"
              />
            ))}
          </div>
        ) : households.length === 0 ? (
          <div className="rumi-surface flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#0075EB]">
                <HouseLine size={20} weight="fill" />
              </span>
              <div>
                <div className="font-display text-sm font-bold text-[#191C1F]">
                  Set up your flat or hostel household
                </div>
                <p className="mt-0.5 text-xs text-[#656B72]">
                  Invite roommates once with a code and pre-fill every new
                  electricity, Wi-Fi, or rent bill in one tap.
                </p>
              </div>
            </div>
            <Link
              href="/households"
              className="rumi-pill-dark min-h-[40px] w-full shrink-0 px-5 py-2 text-xs sm:w-auto"
            >
              <Plus size={14} weight="bold" />
              <span>Create Household</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {households.slice(0, 4).map((item) => (
              <Link
                key={item.household._id}
                href={`/households/${item.household.slug}`}
                className="rumi-surface flex min-w-0 items-center justify-between gap-3 p-4 transition-[border-color,transform] duration-150 active:scale-[0.985] sm:p-5 [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:border-black/20"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-display text-sm font-bold text-[#191C1F] sm:text-base">
                      {item.household.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#F5F6F8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#525860]">
                      {item.household.inviteCode}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#656B72]">
                    <span className="inline-flex items-center gap-1">
                      <UsersThree size={12} weight="bold" />
                      {item.memberCount} members
                    </span>
                    {item.household.area && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} weight="bold" />
                        {item.household.area}
                      </span>
                    )}
                    <span>· {item.potCount} bills</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  <div>
                    <div className="font-display tabular-nums text-sm font-bold text-[#191C1F]">
                      {formatNgn(item.totalPooled)}
                    </div>
                    <div className="text-[10.5px] text-[#656B72]">pooled</div>
                  </div>
                  <ArrowRight size={14} weight="bold" className="text-[#656B72]" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Pots You Organized */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#191C1F] sm:text-lg">
              Your pots
            </h2>
            <p className="text-xs text-[#656B72]">
              Pots you created and manage for your flatmates.
            </p>
          </div>
          <Link
            href="/pots"
            className="text-xs font-semibold text-[#0075EB] hover:underline"
          >
            See all
          </Link>
        </div>

        {!pots ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-[20px] bg-white sm:rounded-[24px]"
              />
            ))}
          </div>
        ) : myPots.length === 0 ? (
          <div className="rumi-surface px-6 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F]">
              <Sparkle size={22} weight="fill" />
            </div>
            <h3 className="font-display mt-3.5 text-base font-bold text-[#191C1F]">
              No personal pots yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-xs text-[#525860]">
              Launch your first electricity, shared MiFi, or rent pot and share
              the link in your roommate group chat.
            </p>
            <Link href="/create" className="rumi-pill-dark mt-5 px-5 py-2.5 text-xs">
              <Plus size={14} weight="bold" />
              <span>Start your first pot</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {myPots.map(({ pot, paidCount, totalContributors }) => {
              const pct = Math.min(
                100,
                Math.round((pot.collectedAmount / pot.targetAmount) * 100),
              );
              return (
                <div
                  key={pot._id}
                  className="rumi-surface flex min-w-0 flex-col justify-between p-5 sm:p-6"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CategoryPill category={pot.category} />
                      <StatusPill status={pot.status} />
                    </div>
                    <Link
                      href={`/pot/${pot.slug}`}
                      className="font-display mt-3.5 block break-words text-lg font-bold tracking-[-0.02em] text-[#191C1F] hover:underline"
                    >
                      {pot.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#656B72]">
                      {formatRelativeTime(pot.createdAt)}
                    </p>
                  </div>

                  <div className="mt-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                      <div className="min-w-0">
                        <span className="font-display tabular-nums text-xl font-bold text-[#191C1F]">
                          {formatNgn(pot.collectedAmount)}
                        </span>
                        <span className="ml-1.5 font-mono text-xs text-[#656B72]">
                          / {formatNgn(pot.targetAmount)}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-[#191C1F]">
                        {paidCount}/{totalContributors} paid
                      </span>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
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

                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/pot/${pot.slug}`}
                        className="rumi-pill-dark min-h-[38px] flex-1 px-4 py-2 text-xs"
                      >
                        <span>Open Pot</span>
                        <ArrowRight size={13} weight="bold" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyPotLink(pot.slug)}
                        className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs"
                      >
                        {copiedSlug === pot.slug ? (
                          <Check size={13} weight="bold" className="text-[#0B7A43]" />
                        ) : (
                          <Copy size={13} weight="bold" />
                        )}
                        <span>{copiedSlug === pot.slug ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Other Active Pots & Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rumi-surface min-w-0 p-4 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#191C1F]">
              Other active pots
            </h2>
            <Link
              href="/pots"
              className="shrink-0 text-xs font-semibold text-[#0075EB] hover:underline"
            >
              Explore all
            </Link>
          </div>

          {!pots ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-[#F5F6F8]" />
              ))}
            </div>
          ) : otherPots.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F6F8] p-5 text-center text-xs text-[#656B72]">
              No other active pots right now.
            </div>
          ) : (
            <div className="space-y-2.5">
              {otherPots.map(({ pot, paidCount, totalContributors }) => (
                <Link
                  key={pot._id}
                  href={`/pot/${pot.slug}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-[#F5F6F8] p-3.5 transition-[border-color,background-color,transform] duration-150 active:scale-[0.985] [@media(hover:hover)]:hover:border-black/20 [@media(hover:hover)]:hover:bg-white"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-[#191C1F]">
                      {pot.title}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[#656B72]">
                      {paidCount}/{totalContributors} paid
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <div className="font-display tabular-nums text-sm font-bold text-[#191C1F]">
                        {formatNgn(pot.collectedAmount)}
                      </div>
                      <div className="text-[10.5px] text-[#656B72]">
                        of {formatNgn(pot.targetAmount)}
                      </div>
                    </div>
                    <ArrowRight size={14} weight="bold" className="hidden text-[#656B72] min-[380px]:block" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rumi-surface min-w-0 p-4 sm:p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#191C1F]">
              Recent activity
            </h2>
            <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#525860]">
              Live
            </span>
          </div>

          {!recentAudit ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-2xl bg-[#F5F6F8]" />
              ))}
            </div>
          ) : recentAudit.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F6F8] p-5 text-center text-xs text-[#656B72]">
              Verified payments, meter checks, and auto-issued tokens will
              appear here in real time.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentAudit.map((entry) => (
                <div
                  key={entry._id}
                  className="flex min-w-0 items-start gap-2.5 rounded-2xl bg-[#F5F6F8] px-3.5 py-3 text-xs"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#191C1F]">
                    {entry.status === "success" ? (
                      <CheckCircle
                        size={14}
                        weight="fill"
                        className="text-[#0B7A43]"
                      />
                    ) : (
                      <Receipt size={13} weight="bold" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words leading-snug text-[#191C1F] [overflow-wrap:anywhere]">{entry.summary}</p>
                    <div className="mt-0.5 text-[11px] text-[#656B72]">
                      {formatRelativeTime(entry.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function DashboardClient() {
  const { isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const convexConfigured = useConvexConfigured();

  const firstName =
    user?.firstName ||
    user?.username ||
    user?.primaryEmailAddress?.emailAddress?.split("@")[0] ||
    "there";
  const email = user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? "";

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-24 sm:pt-28">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8">
        {!isSignedIn ? (
          <div className="rumi-surface mx-auto max-w-xl p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#191C1F] text-white shadow-lg">
              <LockKey size={26} weight="fill" />
            </div>
            <h1 className="font-display mt-5 text-3xl font-bold tracking-[-0.035em] text-[#191C1F]">
              Sign in to open your dashboard
            </h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm text-[#525860]">
              Track your flat&apos;s active pots, pay your share securely, and
              grab auto-issued electricity tokens in one place.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-in?redirect_url=/dashboard"
                className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Log in</span>
                <ArrowRight size={15} weight="bold" />
              </Link>
              <Link
                href="/sign-up?redirect_url=/dashboard"
                className="rumi-pill-outline w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Create free account</span>
              </Link>
            </div>
          </div>
        ) : convexConfigured ? (
          <DashboardLiveData
            firstName={firstName}
            email={email}
            userId={userId ?? ""}
          />
        ) : (
          <div className="space-y-6">
            <section className="rounded-[26px] bg-[#191C1F] p-6 text-white shadow-xl sm:rounded-[30px] sm:p-8">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/85">
                <ShieldCheck size={13} weight="fill" className="text-emerald-400" />
                <span>Welcome back, {firstName}</span>
              </div>
              <h1 className="font-display mt-4 text-3xl font-bold tracking-[-0.035em] sm:text-4xl">
                Your rumi dashboard
              </h1>
              <p className="mt-2 max-w-md text-sm text-white/65">
                Connect Convex (<code className="font-mono text-xs text-white">NEXT_PUBLIC_CONVEX_URL</code>)
                to sync your live pots, roommate contributions, and prepaid tokens.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link href="/create" className="rumi-pill-light px-5 py-2.5 text-sm">
                  <Plus size={15} weight="bold" />
                  <span>Start a Pot</span>
                </Link>
                <Link
                  href="/pots"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/20 bg-white/[0.08] px-5 py-2.5 font-display text-sm font-semibold text-white"
                >
                  Browse Pots
                </Link>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
