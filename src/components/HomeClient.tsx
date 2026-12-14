"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  Bank,
  CheckCircle,
  Clock,
  Lightning,
  Plus,
  ShieldCheck,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";

function CategoryBadge({
  category,
}: {
  category: "electricity" | "data" | "payout";
}) {
  if (category === "electricity") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E1F3FE] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#1F6C9F]">
        <Lightning size={11} weight="fill" />
        Electricity
      </span>
    );
  }
  if (category === "data") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DB] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#956400]">
        <WifiHigh size={11} weight="bold" />
        Shared Data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#346538]">
      <Bank size={11} weight="bold" />
      Bank Payout
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    collecting: "bg-[#FBF3DB] text-[#956400]",
    fulfilling: "bg-[#E1F3FE] text-[#1F6C9F]",
    fulfilled: "bg-[#EDF3EC] text-[#346538]",
    refunding: "bg-[#FDEBEC] text-[#9F2F2D]",
    refunded: "bg-[#FDEBEC] text-[#9F2F2D]",
    failed: "bg-[#FDEBEC] text-[#9F2F2D]",
  };

  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
        styles[status] ?? "bg-[#F7F6F3] text-[#787774]"
      }`}
    >
      {status}
    </span>
  );
}

export function HomeClient() {
  const pots = useQuery(api.pots.listRecent, { limit: 12 });

  return (
    <div className="mx-auto max-w-5xl px-5 pb-28 pt-14 sm:px-6 sm:pt-20">
      {/* Hero Section */}
      <section className="rumi-enter grid items-start gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#787774]">
            <ShieldCheck size={14} weight="bold" className="text-[#346538]" />
            <span>Built for OAU Campus • Powered by Novac Payment API</span>
          </div>

          <h1 className="font-serif text-5xl leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-6xl">
            Split hostel light, Wi-Fi, and rent without chasing alerts.
          </h1>

          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-[#787774]">
            Create a shared pot for your IBEDC prepaid meter, hostel MiFi, or
            off-campus flat bill. Roommates pay their share via Novac, and the
            second the pot hits 100%, Rumi buys the token or disburses the
            payout automatically.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/create"
              className="inline-flex items-center gap-2 rounded-[6px] bg-[#111111] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#333333] active:scale-[0.98]"
            >
              <Plus size={16} weight="bold" />
              <span>Start a Roommate Pot</span>
            </Link>

            <a
              href="#pots"
              className="inline-flex items-center gap-2 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#111111] transition hover:border-[#D4D4D0] active:scale-[0.98]"
            >
              <span>Browse Live Pots</span>
              <ArrowRight size={15} weight="bold" />
            </a>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#EAEAEA] pt-5 font-mono text-[11px] text-[#787774]">
            <span>Card • Transfer • OPay • PalmPay • USSD</span>
            <span>Real-time Convex Sync</span>
            <span>Auto-Refund on Cancel</span>
          </div>
        </div>

        {/* Faux-OS Minimalist Window Preview */}
        <div className="lg:col-span-5">
          <div className="rumi-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EAEAEA] bg-[#FBFBFA] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E2DE]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E2DE]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E2DE]" />
              </div>
              <span className="font-mono text-[10px] text-[#787774]">
                rumi / mayfair-flat-4b
              </span>
              <span className="rounded-full bg-[#EDF3EC] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.06em] text-[#346538]">
                Live
              </span>
            </div>

            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[#787774]">
                    IBEDC Prepaid • Meter 45081927364
                  </div>
                  <div className="mt-1 text-base font-semibold tracking-tight text-[#111111]">
                    Mayfair Flat 4B Light Bill
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-[#111111]">
                  ₦12,000
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#787774]">
                  <span>₦8,000 collected</span>
                  <span>2 of 3 paid</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[4px] bg-[#F1F0EC]">
                  <div className="h-full w-2/3 bg-[#111111]" />
                </div>
              </div>

              <div className="mt-4 divide-y divide-[#EAEAEA] rounded-lg border border-[#EAEAEA]">
                <div className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-medium text-[#111111]">
                    Tunde Adeyemi
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#346538]">
                    <CheckCircle size={13} weight="fill" />
                    ₦4,000 • OPay
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-medium text-[#111111]">
                    Chidinma Okafor
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#346538]">
                    <CheckCircle size={13} weight="fill" />
                    ₦4,000 • Card
                  </span>
                </div>
                <div className="flex items-center justify-between bg-[#FBFBFA] px-3 py-2 text-xs">
                  <span className="font-medium text-[#787774]">
                    Seyi Ogunleye
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#956400]">
                    <Clock size={13} weight="bold" />
                    ₦4,000 pending
                  </span>
                </div>
              </div>

              <div className="mt-4 rounded-md border border-[#EAEAEA] bg-[#F7F6F3] px-3 py-2.5 font-mono text-[11px] text-[#787774]">
                At 100%: auto-triggers{" "}
                <span className="text-[#111111]">
                  POST /BillsPayment/initiateelectricitypurchase
                </span>{" "}
                and broadcasts the 20-digit token to every roommate.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetrical Bento Grid — How Rumi Uses Novac */}
      <section id="how-it-works" className="mt-24">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              End-to-End Novac Architecture
            </div>
            <h2 className="mt-1 font-serif text-3xl tracking-[-0.02em] text-[#111111] sm:text-4xl">
              Three campus pots, zero manual reconciliation.
            </h2>
          </div>
          <p className="max-w-xs text-xs text-[#787774]">
            Every transaction is server-verified via Novac before crediting a
            pot or triggering fulfillment.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-12">
          <div className="rumi-card p-6 md:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#E1F3FE] text-[#1F6C9F]">
                <Lightning size={18} weight="fill" />
              </div>
              <span className="font-mono text-[11px] text-[#787774]">
                Bills Payment API
              </span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[#111111]">
              Prepaid Electricity Pots (IBEDC &amp; All Discos)
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Validate the hostel or flat meter number upfront before anyone
              pays a kobo. As soon as the final roommate clears their share on
              Novac Checkout, Rumi purchases the prepaid units and posts the
              20-digit token straight onto the pot page.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 font-mono text-[11px] text-[#787774]">
              <span className="rounded border border-[#EAEAEA] bg-[#FBFBFA] px-2 py-0.5">
                /validatemeternumber
              </span>
              <span className="rounded border border-[#EAEAEA] bg-[#FBFBFA] px-2 py-0.5">
                /initiateelectricitypurchase
              </span>
            </div>
          </div>

          <div className="rumi-card p-6 md:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#FBF3DB] text-[#956400]">
                <WifiHigh size={18} weight="bold" />
              </div>
              <span className="font-mono text-[11px] text-[#787774]">
                Data Plans API
              </span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[#111111]">
              Shared MiFi &amp; Router Data
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Pick live MTN, Airtel, or Glo bundles for your hostel router SIM.
              Split exam-week data equally and auto-recharge the moment the
              group funds it.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 font-mono text-[11px] text-[#787774]">
              <span className="rounded border border-[#EAEAEA] bg-[#FBFBFA] px-2 py-0.5">
                /dataplans
              </span>
              <span className="rounded border border-[#EAEAEA] bg-[#FBFBFA] px-2 py-0.5">
                /initiatedatapurchase
              </span>
            </div>
          </div>

          <div className="rumi-card p-6 md:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#EDF3EC] text-[#346538]">
                <Bank size={18} weight="bold" />
              </div>
              <span className="font-mono text-[11px] text-[#787774]">
                Payouts &amp; Bank Verify
              </span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[#111111]">
              Verified Rent, Gas &amp; Vendor Payouts
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Verify your landlord or gas vendor&apos;s real NUBAN account name
              with Novac before collecting. Funds disburse directly when target
              is met.
            </p>
          </div>

          <div className="rumi-card p-6 md:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#FDEBEC] text-[#9F2F2D]">
                <ShieldCheck size={18} weight="bold" />
              </div>
              <span className="font-mono text-[11px] text-[#787774]">
                Virtual Accounts + Refunds
              </span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[#111111]">
              Dedicated Pot Account + One-Click Auto-Refund
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Provision a dedicated NGN Virtual Account for direct transfers, or
              pay via Novac Hosted Checkout (Card, OPay, PalmPay, Transfer,
              USSD). If roommates cancel before target, one click triggers
              Novac&apos;s Refund API for every paid contributor.
            </p>
          </div>
        </div>
      </section>

      {/* Live Reactive OAU Campus Pots */}
      <section id="pots" className="mt-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#EAEAEA] pb-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Live Convex Ledger
            </div>
            <h2 className="mt-1 font-serif text-3xl tracking-[-0.02em] text-[#111111]">
              Recent OAU Campus Pots
            </h2>
          </div>
          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111111] underline-offset-4 hover:underline"
          >
            <span>Create a new pot</span>
            <ArrowRight size={13} weight="bold" />
          </Link>
        </div>

        {!pots ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rumi-card h-44 animate-pulse bg-[#FFFFFF] p-6"
              />
            ))}
          </div>
        ) : pots.length === 0 ? (
          <div className="rumi-card p-10 text-center">
            <p className="text-sm text-[#787774]">
              No active pots yet. Create the first electricity, data, or rent
              pot for your flat.
            </p>
            <Link
              href="/create"
              className="mt-4 inline-flex items-center gap-2 rounded-[6px] bg-[#111111] px-4 py-2 text-xs font-medium text-[#FFFFFF]"
            >
              <Plus size={14} weight="bold" />
              <span>Create Pot</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {pots.map(({ pot, paidCount, totalContributors }) => {
              const pct = Math.min(
                100,
                Math.round((pot.collectedAmount / pot.targetAmount) * 100),
              );
              return (
                <Link
                  key={pot._id}
                  href={`/pot/${pot.slug}`}
                  className="rumi-card rumi-card-hover group flex flex-col justify-between p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <CategoryBadge category={pot.category} />
                      <StatusBadge status={pot.status} />
                    </div>

                    <h3 className="mt-3.5 text-base font-semibold tracking-tight text-[#111111] group-hover:underline">
                      {pot.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#787774]">
                      {pot.hostelOrArea} • Created by {pot.creatorName}
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-baseline justify-between font-mono text-xs">
                      <span className="font-semibold text-[#111111]">
                        {formatNgn(pot.collectedAmount)}
                        <span className="font-normal text-[#787774]">
                          {" "}
                          / {formatNgn(pot.targetAmount)}
                        </span>
                      </span>
                      <span className="text-[#787774]">{pct}%</span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[3px] bg-[#F1F0EC]">
                      <div
                        className={`h-full transition-all duration-300 ${
                          pot.status === "fulfilled"
                            ? "bg-[#346538]"
                            : pot.status === "refunded"
                              ? "bg-[#9F2F2D]"
                              : "bg-[#111111]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-[#787774]">
                      <span>
                        {paidCount} of {totalContributors} roommates paid
                      </span>
                      <span className="font-mono">
                        {formatRelativeTime(pot.createdAt)}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
