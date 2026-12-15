"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { useAuth, useUser } from "@clerk/nextjs";
import { LayoutGroup, motion } from "motion/react";
import {
  ArrowRight,
  Bank,
  Lightning,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  Sparkle,
  WifiHigh,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

type ScopeFilter = "all" | "mine";
type CategoryFilter = "all" | "electricity" | "data" | "payout";
type StatusFilter = "all" | "collecting" | "fulfilled" | "refunded" | "archived";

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

function StatusPill({
  status,
  archived,
}: {
  status: string;
  archived?: boolean;
}) {
  if (archived) {
    return (
      <span className="rounded-full bg-[#EFEFF1] px-3 py-1 text-[11px] font-semibold text-[#525860]">
        Archived
      </span>
    );
  }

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

function PotsLiveBoard() {
  const { isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const pots = useQuery(api.pots.listRecent, {
    limit: 50,
    includeArchived: true,
  });

  const [scope, setScope] = useState<ScopeFilter>("all");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const userEmail =
    user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? "";

  const { stats, archivedCount } = useMemo(() => {
    if (!pots) {
      return {
        stats: { total: 0, collecting: 0, fulfilled: 0, pooled: 0 },
        archivedCount: 0,
      };
    }
    let archived = 0;
    const summary = pots.reduce(
      (acc, { pot }) => {
        if (pot.archivedAt !== undefined) {
          archived += 1;
          return acc;
        }
        acc.total += 1;
        if (pot.status === "collecting") acc.collecting += 1;
        if (pot.status === "fulfilled") acc.fulfilled += 1;
        acc.pooled += pot.collectedAmount;
        return acc;
      },
      { total: 0, collecting: 0, fulfilled: 0, pooled: 0 },
    );
    return { stats: summary, archivedCount: archived };
  }, [pots]);

  const filteredPots = useMemo(() => {
    if (!pots) return [];
    const normalizedQuery = query.trim().toLowerCase();

    return pots.filter(({ pot, participantUserIds }) => {
      const isArchived = pot.archivedAt !== undefined;
      if (status === "archived") {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        if (status !== "all" && pot.status !== status) return false;
      }

      if (scope === "mine") {
        const isCreator =
          (typeof userId === "string" && pot.creatorUserId === userId) ||
          (Boolean(userEmail) && pot.creatorEmail.toLowerCase() === userEmail);
        const isParticipant =
          typeof userId === "string" && participantUserIds.includes(userId);
        if (!isCreator && !isParticipant) {
          return false;
        }
      }
      if (category !== "all" && pot.category !== category) return false;
      if (normalizedQuery) {
        const haystack =
          `${pot.title} ${pot.creatorName} ${pot.slug} ${pot.householdName ?? ""}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [pots, scope, category, status, query, userEmail, userId]);

  const hasActiveFilters =
    scope !== "all" || category !== "all" || status !== "all" || query.trim() !== "";

  return (
    <>
      {/* Summary Metrics Strip */}
      <div className="mt-6 grid grid-cols-3 gap-2.5 sm:mt-8 sm:gap-4">
        <div className="rumi-surface min-w-0 p-3.5 sm:p-5">
          <div className="truncate text-[11px] font-medium text-[#656B72] sm:text-xs">
            Live Pots
          </div>
          <div className="font-display tabular-nums mt-1 truncate text-lg font-bold tracking-[-0.03em] text-[#191C1F] sm:text-3xl">
            {pots ? stats.collecting : "—"}
          </div>
        </div>
        <div className="rumi-surface min-w-0 p-3.5 sm:p-5">
          <div className="truncate text-[11px] font-medium text-[#656B72] sm:text-xs">
            Total Pooled
          </div>
          <div className="font-display tabular-nums mt-1 truncate text-lg font-bold tracking-[-0.03em] text-[#191C1F] sm:text-3xl">
            {pots ? formatNgn(stats.pooled) : "—"}
          </div>
        </div>
        <div className="rumi-surface min-w-0 p-3.5 sm:p-5">
          <div className="truncate text-[11px] font-medium text-[#656B72] sm:text-xs">
            Auto-Settled
          </div>
          <div className="font-display tabular-nums mt-1 truncate text-lg font-bold tracking-[-0.03em] text-[#0B7A43] sm:text-3xl">
            {pots ? stats.fulfilled : "—"}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rumi-surface mt-5 p-4 sm:mt-6 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Scope Switcher */}
          <LayoutGroup id="pots-scope-tabs">
            <div className="inline-flex w-fit rounded-full bg-[#F5F6F8] p-1 text-xs">
              {(
                [
                  { id: "all", label: "All Pots" },
                  { id: "mine", label: "My Pots" },
                ] as const
              ).map((tab) => {
                const active = scope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScope(tab.id)}
                    className={`relative min-h-[36px] rounded-full px-4 py-1.5 font-semibold transition-colors duration-150 ${
                      active
                        ? "text-white"
                        : "text-[#656B72] [@media(hover:hover)]:hover:text-[#191C1F]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pots-scope-pill"
                        transition={{
                          type: "spring",
                          stiffness: 440,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-full bg-[#191C1F]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          {/* Search Input */}
          <div className="relative w-full sm:max-w-xs">
            <MagnifyingGlass
              size={16}
              weight="bold"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#656B72]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pots or organizers..."
              className="rumi-input min-h-[42px] py-2 pl-11 pr-10 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#656B72] hover:bg-black/5 hover:text-[#191C1F]"
              >
                <X size={13} weight="bold" />
              </button>
            )}
          </div>
        </div>

        {/* Category & Status Filter Pills */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-black/[0.06] pt-3.5">
          {(
            [
              { id: "all", label: "All categories" },
              { id: "electricity", label: "Electricity" },
              { id: "data", label: "Shared Data" },
              { id: "payout", label: "House Bills" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`min-h-[34px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                category === item.id
                  ? "bg-[#191C1F] text-white"
                  : "bg-[#F5F6F8] text-[#525860] [@media(hover:hover)]:hover:bg-black/10 [@media(hover:hover)]:hover:text-[#191C1F]"
              }`}
            >
              {item.label}
            </button>
          ))}

          <span
            aria-hidden="true"
            className="mx-1 hidden h-4 w-px bg-black/10 sm:inline-block"
          />

          {(
            [
              { id: "all", label: "Any status" },
              { id: "collecting", label: "Collecting" },
              { id: "fulfilled", label: "Fulfilled" },
              { id: "refunded", label: "Refunded" },
              ...(archivedCount > 0
                ? [{ id: "archived" as const, label: `Archived (${archivedCount})` }]
                : []),
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatus(item.id)}
              className={`min-h-[34px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                status === item.id
                  ? "bg-[#E8F3FF] text-[#0075EB]"
                  : "bg-[#F5F6F8] text-[#656B72] [@media(hover:hover)]:hover:text-[#191C1F]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      <div className="mt-6">
        {!pots ? (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="h-60 animate-pulse rounded-[20px] bg-white sm:rounded-[24px]"
              />
            ))}
          </div>
        ) : scope === "mine" && !isSignedIn ? (
          <div className="rumi-surface px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
              <ShieldCheck size={24} weight="fill" />
            </div>
            <h2 className="font-display mt-4 text-xl font-bold text-[#191C1F]">
              Sign in to view your pots
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#525860]">
              Create or log in to your rumi account to track pots you organized
              and see verified bill receipts.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Link
                href="/sign-up?redirect_url=/pots"
                className="rumi-pill-dark px-6 py-2.5 text-sm"
              >
                Create account
              </Link>
              <Link
                href="/sign-in?redirect_url=/pots"
                className="rumi-pill-outline px-6 py-2.5 text-sm"
              >
                Log in
              </Link>
            </div>
          </div>
        ) : filteredPots.length === 0 ? (
          <div className="rumi-surface px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F]">
              <Sparkle size={22} weight="fill" />
            </div>
            <h2 className="font-display mt-4 text-xl font-bold text-[#191C1F]">
              {hasActiveFilters ? "No pots match your filters" : "No pots yet"}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#525860]">
              {hasActiveFilters
                ? "Try clearing a filter or start a fresh pot for your flat."
                : "Start the first pot to split electricity, shared Wi-Fi, or rent automatically."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setScope("all");
                    setCategory("all");
                    setStatus("all");
                    setQuery("");
                  }}
                  className="rumi-pill-outline px-5 py-2.5 text-sm"
                >
                  Reset filters
                </button>
              )}
              <Link href="/create" className="rumi-pill-dark px-6 py-2.5 text-sm">
                <Plus size={15} weight="bold" />
                <span>Start a Pot</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredPots.map(({ pot, paidCount, totalContributors }) => {
              const pct = Math.min(
                100,
                Math.round((pot.collectedAmount / pot.targetAmount) * 100),
              );

              return (
                <Link
                  key={pot._id}
                  href={`/pot/${pot.slug}`}
                  className="rumi-surface group flex min-w-0 flex-col justify-between p-5 transition-[transform,border-color,box-shadow] duration-300 ease-[var(--rumi-ease)] active:scale-[0.985] sm:p-6 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:border-black/20"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <CategoryPill category={pot.category} />
                      <StatusPill
                        status={pot.status}
                        archived={pot.archivedAt !== undefined}
                      />
                    </div>

                    <h2 className="font-display mt-4 break-words text-lg font-bold tracking-[-0.02em] text-[#191C1F] sm:text-xl">
                      {pot.title}
                    </h2>
                    <p className="mt-1 truncate text-xs text-[#656B72]">
                      Organized by {pot.creatorName}
                      {pot.householdName ? ` · ${pot.householdName}` : ""}
                    </p>
                  </div>

                  <div className="mt-6 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0 truncate">
                        <span className="font-display tabular-nums text-xl font-bold text-[#191C1F] sm:text-2xl">
                          {formatNgn(pot.collectedAmount)}
                        </span>
                        <span className="ml-1.5 font-mono text-xs text-[#656B72]">
                          / {formatNgn(pot.targetAmount)}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-[#191C1F]">
                        {pct}%
                      </span>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                      <motion.div
                        initial={false}
                        animate={{ scaleX: pct / 100 }}
                        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                        className={`h-full w-full origin-left rounded-full ${
                          pot.status === "fulfilled"
                            ? "bg-[#0B7A43]"
                            : pot.status === "refunded"
                              ? "bg-[#B42318]"
                              : "bg-[#191C1F]"
                        }`}
                      />
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate text-xs text-[#656B72]">
                        {paidCount} of {totalContributors} paid ·{" "}
                        <span>{formatRelativeTime(pot.createdAt)}</span>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition-[background-color,color,transform] duration-200 ease-[var(--rumi-ease)] [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:bg-[#191C1F] [@media(hover:hover)]:group-hover:text-white">
                        <ArrowRight size={15} weight="bold" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function PotsDirectoryClient() {
  const convexConfigured = useConvexConfigured();

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-24 sm:pt-28">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <h1 className="font-display text-[32px] font-bold leading-[1.06] tracking-[-0.035em] text-[#191C1F] sm:text-5xl">
              Shared pots
            </h1>
            <p className="mt-2.5 text-sm text-[#525860] sm:text-base">
              Join a roommate pot, track live payments, or filter bills by
              category and status.
            </p>
          </div>
          <Link
            href="/create"
            className="rumi-pill-dark w-full px-6 py-3 text-sm sm:w-auto"
          >
            <Plus size={15} weight="bold" />
            <span>Start a Pot</span>
          </Link>
        </div>

        {convexConfigured ? (
          <PotsLiveBoard />
        ) : (
          <div className="rumi-surface mt-8 px-6 py-14 text-center sm:px-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F]">
              <Sparkle size={26} weight="fill" />
            </div>
            <h2 className="font-display mt-5 text-xl font-bold text-[#191C1F] sm:text-2xl">
              No live pots connected yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#525860]">
              Connect your Convex deployment (
              <code className="font-mono text-xs text-[#191C1F]">
                NEXT_PUBLIC_CONVEX_URL
              </code>
              ) to browse and contribute to real-time roommate pots.
            </p>
            <Link href="/create" className="rumi-pill-dark mt-7 px-7 py-3 text-sm">
              <Plus size={15} weight="bold" />
              <span>Start a Pot</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
