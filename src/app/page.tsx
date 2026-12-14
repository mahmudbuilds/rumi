"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  ArrowUpRight,
  Bank,
  Lightning,
  Minus,
  Plus,
  ShieldCheck,
  UsersThree,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { CategoryBadge, PotStatusBadge } from "@/components/StatusBadge";

const FAQ_ITEMS = [
  {
    q: "How does Rumi prevent fake transfer screenshots?",
    a: "Every roommate share is confirmed strictly on the server via Novac GET /api/v1/checkout/{reference}/verify and IP-whitelisted webhooks (18.233.137.110). Client redirect parameters are never trusted.",
  },
  {
    q: "What happens the second the last roommate pays?",
    a: "Convex atomically detects collectedAmount >= targetAmount and triggers Rumi's fulfillment engine: IBEDC prepaid tokens are bought via Novac Bills API, shared router data is credited, or landlord transfers fire via Novac Payouts.",
  },
  {
    q: "What if a roommate backs out before we hit 100%?",
    a: "The pot creator can cancel any unfulfilled pot at any time. Rumi calls Novac POST /api/v1/refund for every paid roommate automatically so nobody loses money.",
  },
];

export default function HomePage() {
  const pots = useQuery(api.pots.listRecent, { limit: 12 });
  const seedDemo = useMutation(api.pots.seedOauDemoPots);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDemo({});
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-5">
      {/* Editorial Hero */}
      <section className="rumi-enter py-20 sm:py-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#346538]" />
            OAU Campus &amp; Off-Campus Bill Pots
          </div>

          <h1 className="mt-6 font-serif text-5xl leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-7xl">
            Split light bills,{" "}
            <span className="italic text-[#787774]">never</span> friendships.
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#2F3437] sm:text-lg">
            Create a shared pot for your flat in Mayfair, Asherifa, Damico, or
            your room on campus. Roommates pay their exact share through Novac
            (Card, OPay, PalmPay, Bank Transfer, or USSD) — and the second you
            hit 100%, Rumi buys the IBEDC token, recharges the shared MiFi, or
            pays the landlord automatically.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/new"
              className="rumi-btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm font-medium"
            >
              Start a Roommate Pot
              <ArrowRight weight="bold" className="h-4 w-4" />
            </Link>
            <a
              href="#live-pots"
              className="rumi-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm font-medium"
            >
              Explore Live Campus Pots
            </a>
          </div>
        </div>
      </section>

      {/* Asymmetrical Bento Grid: 3 Novac Workflows */}
      <section className="pb-20">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Three Automated Flows
            </p>
            <h2 className="mt-1 font-serif text-3xl tracking-[-0.02em] text-[#111111]">
              One Novac ledger from collection to token drop
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="rumi-card rumi-card-hover p-7 md:col-span-7">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FBF3DB] text-[#956400]">
                <Lightning weight="fill" className="h-5 w-5" />
              </span>
              <span className="font-mono text-[11px] text-[#787774]">
                Bills Payment API
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold text-[#111111]">
              Prepaid Electricity Pots (IBEDC &amp; All Discos)
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Validate the hostel or flat prepaid meter live before anyone pays.
              Once every flatmate completes their Novac share, Rumi purchases
              the units and broadcasts the 20-digit token straight to everyone.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#F7F6F3] px-2.5 py-1 font-mono text-[11px] text-[#2F3437]">
                validatemeternumber
              </span>
              <span className="rounded-full bg-[#F7F6F3] px-2.5 py-1 font-mono text-[11px] text-[#2F3437]">
                initiateelectricitypurchase
              </span>
            </div>
          </div>

          <div className="rumi-card rumi-card-hover p-7 md:col-span-5">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#E1F3FE] text-[#1F6C9F]">
                <WifiHigh weight="bold" className="h-5 w-5" />
              </span>
              <span className="font-mono text-[11px] text-[#787774]">
                Data Bundles API
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold text-[#111111]">
              Shared MiFi &amp; Router Data
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Pool MTN, Airtel, or Glo router bundles during exam week without
              one roommate fronting ₦10,000 alone.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#F7F6F3] px-2.5 py-1 font-mono text-[11px] text-[#2F3437]">
                dataplans
              </span>
              <span className="rounded-full bg-[#F7F6F3] px-2.5 py-1 font-mono text-[11px] text-[#2F3437]">
                initiatedatapurchase
              </span>
            </div>
          </div>

          <div className="rumi-card rumi-card-hover p-7 md:col-span-5">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EDF3EC] text-[#346538]">
                <Bank weight="bold" className="h-5 w-5" />
              </span>
              <span className="font-mono text-[11px] text-[#787774]">
                Payouts &amp; Bank Verify
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold text-[#111111]">
              Landlord, Gas &amp; Hostel Repairs
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Verify the caretaker or vendor bank account name upfront via
              Novac, collect shares, and disburse automatically at 100%.
            </p>
          </div>

          <div className="rumi-card rumi-card-hover p-7 md:col-span-7">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDEBEC] text-[#9F2F2D]">
                <ShieldCheck weight="fill" className="h-5 w-5" />
              </span>
              <span className="font-mono text-[11px] text-[#787774]">
                Virtual Accounts + Refunds
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold text-[#111111]">
              Zero-Trust Verification &amp; One-Click Refunds
            </h3>
            <p className="mt-2 text-sm text-[#787774]">
              Generate a dedicated NGN virtual account per pot for direct bank
              transfers, verify every transaction server-side before crediting,
              and refund all paid roommates instantly via Novac Refund API if a
              plan gets cancelled.
            </p>
          </div>
        </div>
      </section>

      {/* Live Campus Pots Section */}
      <section id="live-pots" className="border-t border-[#EAEAEA] py-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Real-Time Convex Feed
            </p>
            <h2 className="mt-1 font-serif text-3xl tracking-[-0.02em] text-[#111111]">
              Active OAU Campus Pots
            </h2>
          </div>
          <Link
            href="/new"
            className="rumi-btn-secondary inline-flex items-center gap-1.5 self-start px-3.5 py-2 text-xs font-medium sm:self-auto"
          >
            <Plus weight="bold" className="h-3.5 w-3.5" />
            Create Your Pot
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {pots === undefined && (
            <>
              <div className="rumi-card h-52 animate-pulse p-6" />
              <div className="rumi-card h-52 animate-pulse p-6" />
            </>
          )}

          {pots && pots.length === 0 && (
            <div className="rumi-card col-span-full p-8 text-center">
              <p className="text-sm text-[#787774]">
                No campus pots yet. Create your first roommate pot or load two
                realistic OAU demo pots.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSeed}
                  disabled={seeding}
                  className="rumi-btn-secondary px-4 py-2 text-xs font-medium"
                >
                  {seeding ? "Seeding..." : "Load OAU Demo Pots"}
                </button>
                <Link
                  href="/new"
                  className="rumi-btn-primary px-4 py-2 text-xs font-medium"
                >
                  Start a Pot
                </Link>
              </div>
            </div>
          )}

          {pots?.map(({ pot, paidCount, totalContributors }) => {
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CategoryBadge category={pot.category} />
                      <PotStatusBadge status={pot.status} />
                    </div>
                    <span className="font-mono text-[11px] text-[#787774]">
                      {formatRelativeTime(pot.createdAt)}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-semibold text-[#111111] group-hover:underline">
                    {pot.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#787774]">
                    {pot.hostelOrArea} &middot; Created by {pot.creatorName}
                  </p>
                </div>

                <div className="mt-6">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-base font-semibold text-[#111111]">
                      {formatNgn(pot.collectedAmount)}
                      <span className="font-normal text-[#787774]">
                        {" "}
                        / {formatNgn(pot.targetAmount)}
                      </span>
                    </span>
                    <span className="font-mono text-xs text-[#787774]">
                      {pct}%
                    </span>
                  </div>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAEAEA]">
                    <div
                      className="h-full rounded-full bg-[#111111] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-[#787774]">
                    <span className="inline-flex items-center gap-1.5">
                      <UsersThree weight="bold" className="h-3.5 w-3.5" />
                      {paidCount} of {totalContributors} roommates paid
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#111111]">
                      Open Pot
                      <ArrowUpRight weight="bold" className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Editorial FAQ Strip */}
      <section className="border-t border-[#EAEAEA] py-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Security &amp; Guarantees
            </p>
            <h2 className="mt-1 font-serif text-3xl tracking-[-0.02em] text-[#111111]">
              Built for real campus trust
            </h2>
          </div>

          <div className="md:col-span-8">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="border-b border-[#EAEAEA] py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="text-sm font-medium text-[#111111]">
                      {item.q}
                    </span>
                    {isOpen ? (
                      <Minus weight="bold" className="h-4 w-4 shrink-0 text-[#787774]" />
                    ) : (
                      <Plus weight="bold" className="h-4 w-4 shrink-0 text-[#787774]" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm leading-relaxed text-[#787774]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
