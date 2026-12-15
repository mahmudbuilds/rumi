"use client";

import Link from "next/link";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  CheckCircle,
  LockKey,
  Plus,
  Receipt,
  ShieldCheck,
  SignOut,
  UserCircle,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

function MemberOrganizedPots({ email }: { email: string }) {
  const pots = useQuery(api.pots.listRecent, { limit: 50 });

  if (!pots) {
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#F5F6F8]" />
        ))}
      </div>
    );
  }

  const mine = pots.filter(
    ({ pot }) => pot.creatorEmail.toLowerCase() === email.toLowerCase(),
  );

  if (mine.length === 0) {
    return (
      <div className="rounded-2xl bg-[#F5F6F8] p-6 text-center">
        <p className="text-sm font-medium text-[#191C1F]">
          You haven&apos;t created any pots yet.
        </p>
        <p className="mt-1 text-xs text-[#656B72]">
          Start an electricity, shared MiFi data, or rent pot in 30 seconds.
        </p>
        <Link href="/create" className="rumi-pill-dark mt-4 px-5 py-2.5 text-xs">
          <Plus size={14} weight="bold" />
          <span>Start a Pot</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {mine.map(({ pot, paidCount, totalContributors }) => (
        <Link
          key={pot._id}
          href={`/pot/${pot.slug}`}
          className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F6F8] p-3.5 transition-[border-color,background-color,transform] duration-150 active:scale-[0.985] sm:p-4 [@media(hover:hover)]:hover:border-black/20 [@media(hover:hover)]:hover:bg-white"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-sm font-bold text-[#191C1F]">
              {pot.title}
            </div>
            <div className="mt-0.5 truncate text-xs text-[#656B72]">
              {paidCount}/{totalContributors} paid · {formatRelativeTime(pot.createdAt)}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="text-right">
              <div className="font-display tabular-nums text-sm font-bold text-[#191C1F]">
                {formatNgn(pot.collectedAmount)}
              </div>
              <div className="text-[11px] capitalize text-[#656B72]">
                {pot.status}
              </div>
            </div>
            <ArrowRight size={15} weight="bold" className="hidden text-[#656B72] min-[380px]:block" />
          </div>
        </Link>
      ))}
    </div>
  );
}

export function AccountClient() {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const convexConfigured = useConvexConfigured();

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "Rumi Member";

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-24 sm:pt-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {!isSignedIn ? (
          <div className="rumi-surface p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#191C1F] text-white shadow-lg">
              <UserCircle size={30} weight="fill" />
            </div>
            <h1 className="font-display mt-5 text-3xl font-bold tracking-[-0.035em] text-[#191C1F] sm:text-4xl">
              Your rumi account
            </h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm text-[#525860]">
              Every contributor on rumi uses a verified account so payments,
              automatic electricity tokens, and instant refunds stay protected.
            </p>

            <div className="mx-auto mt-6 grid max-w-lg gap-3 text-left sm:grid-cols-3">
              {[
                {
                  icon: ShieldCheck,
                  title: "Verified shares",
                  sub: "Every contribution tied to your account",
                },
                {
                  icon: Receipt,
                  title: "Saved tokens",
                  sub: "Access prepaid meter tokens anytime",
                },
                {
                  icon: LockKey,
                  title: "Instant refunds",
                  sub: "Protected if a flat pot cancels early",
                },
              ].map((perk) => {
                const Icon = perk.icon;
                return (
                  <div
                    key={perk.title}
                    className="rounded-2xl bg-[#F5F6F8] p-3.5"
                  >
                    <Icon size={18} weight="bold" className="text-[#191C1F]" />
                    <div className="font-display mt-2 text-xs font-bold text-[#191C1F]">
                      {perk.title}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#656B72]">
                      {perk.sub}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-up?redirect_url=/account"
                className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Create free account</span>
                <ArrowRight size={15} weight="bold" />
              </Link>
              <Link
                href="/sign-in?redirect_url=/account"
                className="rumi-pill-outline w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Log in</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            {/* Profile Card */}
            <section className="overflow-hidden rounded-[24px] bg-[#191C1F] p-5 text-white shadow-xl sm:rounded-[28px] sm:p-8">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/14 font-display text-xl font-bold text-white">
                    {fullName
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle size={12} weight="fill" />
                      <span>Verified Account</span>
                    </div>
                    <h1 className="font-display mt-1.5 truncate text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                      {fullName}
                    </h1>
                    <p className="truncate text-xs text-white/65">{email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => signOut({ redirectUrl: "/" })}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.97] [@media(hover:hover)]:hover:bg-white/18"
                >
                  <SignOut size={15} weight="bold" />
                  <span>Sign out</span>
                </button>
              </div>
            </section>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <Link
                href="/create"
                className="rumi-surface flex min-w-0 items-center justify-between gap-2 p-3.5 transition-[border-color,transform] duration-150 active:scale-[0.98] sm:gap-3 sm:p-5 [@media(hover:hover)]:hover:border-black/20"
              >
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-[#191C1F]">
                    Start a Pot
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#656B72]">
                    Split a new bill
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#191C1F] text-white sm:h-9 sm:w-9">
                  <Plus size={16} weight="bold" />
                </span>
              </Link>

              <Link
                href="/pots"
                className="rumi-surface flex min-w-0 items-center justify-between gap-2 p-3.5 transition-[border-color,transform] duration-150 active:scale-[0.98] sm:gap-3 sm:p-5 [@media(hover:hover)]:hover:border-black/20"
              >
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-[#191C1F]">
                    Explore Pots
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#656B72]">
                    Pay your share
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] sm:h-9 sm:w-9">
                  <ArrowRight size={16} weight="bold" />
                </span>
              </Link>
            </div>

            {/* Organized Pots */}
            <section className="rumi-surface min-w-0 p-4 sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[#191C1F]">
                    Pots you organized
                  </h2>
                  <p className="mt-0.5 text-xs text-[#656B72]">
                    Manage shares, tokens, and refunds for your flat pots.
                  </p>
                </div>
                <Link
                  href="/pots"
                  className="shrink-0 text-xs font-semibold text-[#0075EB] hover:underline"
                >
                  View all
                </Link>
              </div>

              {convexConfigured && email ? (
                <MemberOrganizedPots email={email} />
              ) : (
                <div className="rounded-2xl bg-[#F5F6F8] p-6 text-center text-xs text-[#656B72]">
                  Connect Convex to sync your organized pots in real time.
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
