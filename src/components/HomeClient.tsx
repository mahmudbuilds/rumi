"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowsLeftRight,
  Bank,
  CheckCircle,
  Clock,
  CreditCard,
  DeviceMobile,
  Lightning,
  LockKey,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkle,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { RevolutHero } from "./RevolutHero";
import { JudgeAuditDrawer } from "./JudgeAuditDrawer";

type ShowcaseTab = "electricity" | "data" | "payout";

const SHOWCASE_MODES: Record<
  ShowcaseTab,
  {
    pill: string;
    label: string;
    amount: string;
    badge: string;
    headline: string;
    description: string;
    accentColor: string;
    resultTitle: string;
    resultValue: string;
    resultSub: string;
    contributors: { name: string; share: string; channel: string; paid: boolean }[];
  }
> = {
  electricity: {
    pill: "Electricity",
    label: "IBEDC Prepaid · Flat 4B",
    amount: "₦12,000",
    badge: "Auto-Token",
    headline: "Zero darkness, zero chasing",
    description:
      "Confirm your meter details upfront before anyone pays. The second the last flatmate clears their share, your 20-digit prepaid token drops straight into the group.",
    accentColor: "#0075EB",
    resultTitle: "Prepaid Token Ready",
    resultValue: "4829 1920 8471 3304 9125",
    resultSub: "148.6 kWh · Sent to all 3 roommates",
    contributors: [
      { name: "Tunde Adeyemi", share: "₦4,000", channel: "OPay", paid: true },
      { name: "Chidinma Okafor", share: "₦4,000", channel: "Card", paid: true },
      { name: "Seyi Ogunleye", share: "₦4,000", channel: "Bank Transfer", paid: true },
    ],
  },
  data: {
    pill: "Shared Data",
    label: "Moremi Hall · Hostel MiFi",
    amount: "₦10,000",
    badge: "Instant Top-up",
    headline: "Exam-week Wi-Fi, funded together",
    description:
      "Pick an MTN, Airtel, or Glo bundle for your shared router. Split the cost equally and recharge the router SIM automatically the moment everyone pays.",
    accentColor: "#F59E0B",
    resultTitle: "MTN 75GB Monthly Plan",
    resultValue: "0806 789 0123",
    resultSub: "Activated automatically · Valid 30 days",
    contributors: [
      { name: "Adaeze Nwosu", share: "₦2,500", channel: "PalmPay", paid: true },
      { name: "Tobi Balogun", share: "₦2,500", channel: "Card", paid: true },
      { name: "Femi Adebayo", share: "₦2,500", channel: "Transfer", paid: true },
    ],
  },
  payout: {
    pill: "House Bills",
    label: "Asherifa · Rent & Gas",
    amount: "₦18,000",
    badge: "Direct Payout",
    headline: "Rent, gas, and repairs settled clean",
    description:
      "Verify your landlord or vendor's account name before collecting a single naira. Once the pot hits 100%, money transfers straight to them with a shared receipt.",
    accentColor: "#10B981",
    resultTitle: "Landlord Payout Cleared",
    resultValue: "₦18,000 Sent",
    resultSub: "GTBank · Verified account receipt shared",
    contributors: [
      { name: "Kemi Oladele", share: "₦6,000", channel: "Bank Transfer", paid: true },
      { name: "Damilola Sanni", share: "₦6,000", channel: "OPay", paid: true },
      { name: "Yusuf Ibrahim", share: "₦6,000", channel: "Pending", paid: false },
    ],
  },
};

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

export function HomeClient() {
  const pots = useQuery(api.pots.listRecent, { limit: 12 });
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("electricity");
  const [auditOpen, setAuditOpen] = useState(false);
  const [novacMode, setNovacMode] = useState<"test" | "live" | "unconfigured">(
    "unconfigured",
  );
  const activeMode = SHOWCASE_MODES[activeTab];

  useEffect(() => {
    let active = true;
    fetch("/api/novac/status")
      .then((res) => res.json())
      .then((data: { mode?: "test" | "live" | "unconfigured" }) => {
        if (active && data.mode) {
          setNovacMode(data.mode);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-white text-[#191C1F]">
      {/* 1. Signature Revolut-style 1-Person -> 3-People Scroll Hero */}
      <RevolutHero />

      {/* 2. Crisp Value Props Strip (Pure White) */}
      <section className="border-t border-black/[0.06] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1100px] px-5 sm:px-8">
          <p className="font-display text-center text-2xl font-bold tracking-[-0.03em] text-[#191C1F] sm:text-3xl">
            Everything your flat needs to split bills without drama.
          </p>

          <div className="mt-12 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {[
              {
                icon: CreditCard,
                title: "Pay Your Way",
                detail: "Card, bank transfer, OPay, PalmPay, or USSD",
              },
              {
                icon: Lightning,
                title: "Auto-Pays at 100%",
                detail: "Electricity tokens and data land the instant you finish",
              },
              {
                icon: ArrowsLeftRight,
                title: "Live Progress",
                detail: "Everyone sees who has paid in real time — no screenshots",
              },
              {
                icon: ShieldCheck,
                title: "Instant Refunds",
                detail: "Cancel an unfinished pot and everyone gets refunded",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex flex-col items-center text-center"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
                    <Icon size={22} weight="bold" />
                  </div>
                  <div className="font-display mt-4 text-sm font-bold text-[#191C1F]">
                    {item.title}
                  </div>
                  <p className="mt-1 max-w-[210px] text-xs leading-relaxed text-[#656B72]">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Pure Black Interactive Product Stage (Zero Background Photo — Crisp UI Only) */}
      <section
        id="pot-modes"
        className="relative overflow-hidden bg-black py-24 text-white sm:py-32"
      >
        {/* Subtle restrained ambient radial glow matching active bill mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-[130px] transition-colors duration-700"
          style={{ backgroundColor: activeMode.accentColor }}
        />

        <div className="relative z-10 mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.035em] text-white sm:text-5xl lg:text-[56px]">
              {activeMode.headline}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
              {activeMode.description}
            </p>

            {/* Revolut-Style Pill Switcher */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
              {(["electricity", "data", "payout"] as ShowcaseTab[]).map(
                (tab) => {
                  const isSelected = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`rounded-full px-6 py-2.5 font-display text-sm font-semibold transition-all duration-200 ${
                        isSelected
                          ? "bg-white text-[#191C1F] shadow-lg"
                          : "border border-white/20 bg-white/[0.06] text-white/85 hover:border-white/40 hover:bg-white/12"
                      }`}
                    >
                      {SHOWCASE_MODES[tab].pill}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          {/* Crisp Interactive Dual-Panel Consumer Product Preview */}
          <div className="mx-auto mt-14 max-w-[920px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: [0.35, 0, 0, 1] }}
                className="grid gap-5 md:grid-cols-12"
              >
                {/* Left Card: Sleek Pot Balance & Outcome */}
                <div className="flex flex-col justify-between rounded-[28px] border border-white/12 bg-[#121417] p-7 md:col-span-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-white/65">
                        {activeMode.label}
                      </span>
                      <span className="rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold text-[#191C1F]">
                        {activeMode.badge}
                      </span>
                    </div>

                    <div className="font-display tabular-nums mt-5 text-5xl font-bold tracking-[-0.04em] text-white">
                      {activeMode.amount}
                    </div>

                    {/* Progress bar */}
                    <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: activeTab === "payout" ? "67%" : "100%",
                          backgroundColor: activeMode.accentColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Crisp Consumer Outcome Card (NO API URLs!) */}
                  <div className="mt-8 rounded-2xl bg-white p-4 text-[#191C1F]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0B7A43]">
                      <Receipt size={15} weight="fill" />
                      <span>{activeMode.resultTitle}</span>
                    </div>
                    <div className="font-display tabular-nums mt-1.5 text-lg font-bold tracking-tight text-[#191C1F]">
                      {activeMode.resultValue}
                    </div>
                    <div className="mt-0.5 text-xs text-[#656B72]">
                      {activeMode.resultSub}
                    </div>
                  </div>
                </div>

                {/* Right Card: Roommate Payment Feed */}
                <div className="flex flex-col justify-between rounded-[28px] border border-white/12 bg-[#121417] p-7 md:col-span-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-white">
                        Roommate Shares
                      </span>
                      <span className="text-xs text-white/55">
                        Live updates
                      </span>
                    </div>

                    <div className="mt-5 space-y-3">
                      {activeMode.contributors.map((person) => (
                        <div
                          key={person.name}
                          className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 py-3.5"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 font-display text-xs font-bold text-white">
                              {person.name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")}
                            </span>
                            <div>
                              <div className="text-sm font-semibold text-white">
                                {person.name}
                              </div>
                              <div className="text-xs text-white/55">
                                {person.channel}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-display tabular-nums text-sm font-bold text-white">
                              {person.share}
                            </div>
                            <div
                              className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${
                                person.paid
                                  ? "text-emerald-400"
                                  : "text-amber-300"
                              }`}
                            >
                              {person.paid ? (
                                <CheckCircle size={12} weight="fill" />
                              ) : (
                                <Clock size={12} weight="bold" />
                              )}
                              <span>{person.paid ? "Cleared" : "Waiting"}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-6">
                    <Link
                      href="/create"
                      className="rumi-pill-light w-full px-6 py-3 text-sm"
                    >
                      <span>Start a Pot</span>
                      <ArrowRight size={15} weight="bold" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* 4. Crisp Light Bento — Active Campus Pots */}
      <section id="pots" className="bg-[#F5F6F8] py-24 text-[#191C1F] sm:py-32">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.035em] text-[#191C1F] sm:text-5xl">
                Active campus pots
              </h2>
              <p className="mt-3 text-base text-[#525860]">
                Open any pot to pay your share, copy the flat&apos;s bank
                transfer account, or grab your prepaid electricity token.
              </p>
            </div>
            <Link href="/create" className="rumi-pill-dark px-7 py-3 text-sm">
              <Plus size={15} weight="bold" />
              <span>Start a Pot</span>
            </Link>
          </div>

          <div className="mt-12">
            {!pots ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-64 animate-pulse rounded-[24px] bg-white"
                  />
                ))}
              </div>
            ) : pots.length === 0 ? (
              <div className="rumi-surface px-8 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F]">
                  <Sparkle size={26} weight="fill" />
                </div>
                <h3 className="font-display mt-5 text-2xl font-bold text-[#191C1F]">
                  No active pots yet
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#525860]">
                  Start the first electricity, shared MiFi data, or house rent
                  pot and drop the link in your roommate group chat.
                </p>
                <Link
                  href="/create"
                  className="rumi-pill-dark mt-7 px-7 py-3 text-sm"
                >
                  <Plus size={15} weight="bold" />
                  <span>Start a Pot</span>
                </Link>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {pots.map(({ pot, paidCount, totalContributors }) => {
                  const pct = Math.min(
                    100,
                    Math.round((pot.collectedAmount / pot.targetAmount) * 100),
                  );

                  return (
                    <Link
                      key={pot._id}
                      href={`/pot/${pot.slug}`}
                      className="rumi-surface group relative flex flex-col justify-between p-6 transition-all duration-300 hover:-translate-y-1 hover:border-black/20"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <CategoryPill category={pot.category} />
                          <StatusPill status={pot.status} />
                        </div>

                        <h3 className="font-display mt-5 text-xl font-bold tracking-[-0.02em] text-[#191C1F]">
                          {pot.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#656B72]">
                          {pot.hostelOrArea} · {pot.creatorName}
                        </p>
                      </div>

                      <div className="mt-8">
                        <div className="flex items-baseline justify-between">
                          <div>
                            <span className="font-display tabular-nums text-2xl font-bold text-[#191C1F]">
                              {formatNgn(pot.collectedAmount)}
                            </span>
                            <span className="ml-1.5 font-mono text-xs text-[#656B72]">
                              / {formatNgn(pot.targetAmount)}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#191C1F]">
                            {pct}%
                          </span>
                        </div>

                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              pot.status === "fulfilled"
                                ? "bg-[#0B7A43]"
                                : pot.status === "refunded"
                                  ? "bg-[#B42318]"
                                  : "bg-[#191C1F]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="mt-5 flex items-center justify-between">
                          <div className="text-xs text-[#656B72]">
                            {paidCount} of {totalContributors} paid ·{" "}
                            <span>{formatRelativeTime(pot.createdAt)}</span>
                          </div>
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition group-hover:bg-[#191C1F] group-hover:text-white">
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
        </div>
      </section>

      {/* 5. High-Contrast White Security Section */}
      <section id="security" className="bg-white py-24 sm:py-32">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#191C1F] text-white shadow-[0_14px_34px_rgba(25,28,31,0.22)]">
              <ShieldCheck size={32} weight="fill" />
            </div>
            <h2 className="font-display mt-6 text-4xl font-bold leading-[1.04] tracking-[-0.035em] text-[#191C1F] sm:text-5xl">
              Your flat&apos;s money, protected end to end
            </h2>
            <p className="mt-4 text-base text-[#525860]">
              No more blurry transfer screenshots or holding everyone&apos;s
              cash in one person&apos;s personal account.
            </p>
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: LockKey,
                title: "Verified Every Time",
                body: "Every meter number, bank account, and payment is verified automatically before any money moves.",
              },
              {
                icon: DeviceMobile,
                title: "Dedicated Pot Account",
                body: "Want to pay by bank transfer? Spin up a dedicated account number for your flat and transfer from any bank app.",
              },
              {
                icon: CheckCircle,
                title: "Automatic Refunds",
                body: "If your flat cancels before hitting the target, everyone who already paid gets refunded in a single tap.",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="rumi-surface p-7">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
                    <Icon size={22} weight="bold" />
                  </div>
                  <h3 className="font-display mt-5 text-lg font-bold tracking-[-0.02em] text-[#191C1F]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#525860]">
                    {card.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Closing CTA & Sleek Dark Footer */}
      <footer className="bg-[#191C1F] text-white">
        <div className="mx-auto max-w-[1160px] px-5 py-20 sm:px-8 sm:py-24">
          <div className="flex flex-col items-start justify-between gap-8 border-b border-white/10 pb-16 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.035em] text-white sm:text-5xl">
                Stop chasing roommates for light money.
              </h2>
              <p className="mt-4 text-sm text-white/65 sm:text-base">
                Create your first shared pot in thirty seconds and let rumi
                handle the collecting, tracking, and paying.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/create" className="rumi-pill-light px-7 py-3.5 text-sm">
                Start a Pot
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex items-center justify-center rounded-full border border-white/25 px-7 py-3.5 font-display text-sm font-semibold text-white transition hover:border-white hover:bg-white/10"
              >
                Create account
              </Link>
            </div>
          </div>

          <div className="mt-10 flex flex-col justify-between gap-4 text-xs text-white/50 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="font-display text-lg font-bold tracking-[-0.04em] text-white">
                rumi
              </span>
              <span>·</span>
              <span>Shared bills, auto-paid for campus living</span>
            </div>
            <div className="flex items-center gap-5">
              <Link href="/create" className="transition hover:text-white">
                Create Pot
              </Link>
              <Link href="/sign-in" className="transition hover:text-white">
                Log in
              </Link>
              <Link href="/sign-up" className="transition hover:text-white">
                Sign up
              </Link>
              <button
                type="button"
                onClick={() => setAuditOpen(true)}
                className="transition hover:text-white"
              >
                System Status
              </button>
            </div>
          </div>
        </div>
      </footer>

      <JudgeAuditDrawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        novacMode={novacMode}
      />
    </div>
  );
}
