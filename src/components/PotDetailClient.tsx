"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import {
  ArrowLeft,
  ArrowsClockwise,
  Bank,
  Check,
  CheckCircle,
  Clock,
  Copy,
  Lightning,
  Receipt,
  ShareNetwork,
  ShieldCheck,
  WarningCircle,
  WifiHigh,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

export function PotDetailClient({ slug }: { slug: string }) {
  const convexConfigured = useConvexConfigured();

  if (!convexConfigured) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 text-center">
        <h1 className="font-display text-3xl font-bold text-[#191C1F]">
          Live pots unavailable
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#656B72]">
          Convex is not configured for this deployment. Set{" "}
          <code className="font-mono text-xs text-[#191C1F]">
            NEXT_PUBLIC_CONVEX_URL
          </code>{" "}
          to connect to your live pots database.
        </p>
        <Link href="/" className="rumi-pill-dark mt-6 px-6 py-3 text-sm">
          <ArrowLeft size={15} weight="bold" />
          <span>Back to rumi</span>
        </Link>
      </div>
    );
  }

  return <PotDetailContent slug={slug} />;
}

function PotDetailContent({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const paymentParam = searchParams.get("payment");
  const refParam = searchParams.get("ref");

  const data = useQuery(api.pots.getBySlug, { slug });
  const potId = data?.pot._id;
  const potLogs = useQuery(
    api.audit.listByPot,
    potId ? { potId, limit: 25 } : "skip",
  );

  const [payingId, setPayingId] = useState<string | null>(null);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [creatingVa, setCreatingVa] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  const copyText = async (label: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 1600);
  };

  if (data === undefined) {
    return (
      <div className="min-h-[100dvh] bg-[#F5F6F8] px-5 pt-28 sm:px-6">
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
          Pot not found
        </h1>
        <p className="mt-2 text-sm text-[#656B72]">
          This share link may be invalid or no longer exists.
        </p>
        <Link href="/" className="rumi-pill-dark mt-6 px-6 py-3 text-sm">
          <ArrowLeft size={15} weight="bold" />
          <span>Back to rumi</span>
        </Link>
      </div>
    );
  }

  const { pot, contributions } = data;
  const pct = Math.min(
    100,
    Math.round((pot.collectedAmount / pot.targetAmount) * 100),
  );
  const remaining = Math.max(0, pot.targetAmount - pot.collectedAmount);
  const paidCount = contributions.filter((c) => c.status === "paid").length;

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pot/${pot.slug}`
      : `/pot/${pot.slug}`;

  const whatsappText = encodeURIComponent(
    pot.fulfillment?.token
      ? `${pot.title} is 100% funded on Rumi! Meter Token: ${pot.fulfillment.token} (${pot.fulfillment.units ?? ""}). View receipt: ${shareUrl}`
      : `Drop your share for "${pot.title}" (${formatNgn(pot.collectedAmount)} / ${formatNgn(pot.targetAmount)} funded) on Rumi: ${shareUrl}`,
  );

  const handlePayShare = async (contributionId: Id<"contributions">) => {
    setActionError(null);
    setActionSuccess(null);
    setPayingId(contributionId);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not start checkout.");
      } else if (json.paymentRedirectUrl) {
        window.location.href = json.paymentRedirectUrl;
      }
    } catch {
      setActionError("Network error while starting checkout.");
    } finally {
      setPayingId(null);
    }
  };

  const handleManualVerify = async (transactionReference: string) => {
    setActionError(null);
    setActionSuccess(null);
    setVerifyingRef(transactionReference);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionReference }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Verification failed.");
      } else if (json.verified) {
        setActionSuccess(
          `Payment ${transactionReference} confirmed. Your pot balance is up to date.`,
        );
      } else {
        setActionError(
          `Payment ${transactionReference} is currently "${json.status}". Try again shortly.`,
        );
      }
    } catch {
      setActionError("Network error while verifying transaction.");
    } finally {
      setVerifyingRef(null);
    }
  };

  const handleCreateVirtualAccount = async () => {
    setActionError(null);
    setActionSuccess(null);
    setCreatingVa(true);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/virtual-account`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not generate virtual account.");
      } else {
        setActionSuccess(
          `Provisioned ${json.virtualAccount.bankName} account ${json.virtualAccount.accountNumber}.`,
        );
      }
    } catch {
      setActionError("Network error while provisioning virtual account.");
    } finally {
      setCreatingVa(false);
    }
  };

  const handleCancelAndRefund = async () => {
    setActionError(null);
    setActionSuccess(null);
    setRefunding(true);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/refund`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Refund request failed.");
      } else {
        setActionSuccess(
          `Pot cancelled. Refunds started for ${json.refundedCount} paid contributor(s).`,
        );
      }
    } catch {
      setActionError("Network error while initiating refunds.");
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-28 pt-28">
      <div className="mx-auto max-w-4xl px-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/#pots"
            className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#191C1F] transition hover:border-black/30"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>All Pots</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText("link", shareUrl)}
              className="rumi-pill-outline px-4 py-2 text-xs"
            >
              {copiedLabel === "link" ? (
                <Check size={14} weight="bold" className="text-[#0B7A43]" />
              ) : (
                <Copy size={14} weight="bold" />
              )}
              <span>{copiedLabel === "link" ? "Link Copied" : "Copy Link"}</span>
            </button>

            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rumi-pill-dark px-4 py-2 text-xs"
            >
              <ShareNetwork size={14} weight="bold" />
              <span>Share on WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Callback Banners */}
        {paymentParam === "verified" && (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={18} weight="fill" className="shrink-0" />
            <span>
              Payment confirmed
              {refParam ? ` (${refParam})` : ""}. Pot progress updated live.
            </span>
          </div>
        )}

        {paymentParam === "pending" && (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-[#FFF5DF] px-4 py-3.5 text-xs font-medium text-[#9A5B00]">
            <Clock size={18} weight="bold" className="shrink-0" />
            <span>
              Payment is confirming
              {refParam ? ` (${refParam})` : ""}. This page updates automatically
              once cleared.
            </span>
          </div>
        )}

        {paymentParam === "failed" && (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3.5 text-xs font-medium text-[#B42318]">
            <WarningCircle size={18} weight="fill" className="shrink-0" />
            <span>
              The payment did not go through. You can retry your share below.
            </span>
          </div>
        )}

        {actionError && (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3.5 text-xs font-medium text-[#B42318]">
            <WarningCircle size={18} weight="fill" className="shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={18} weight="fill" className="shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Pot Hero Summary Card (Revolut High-Contrast Dark Header) */}
        <section className="mt-6 overflow-hidden rounded-[28px] bg-[#191C1F] p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold capitalize text-white">
                  {pot.category === "electricity" ? (
                    <Lightning size={12} weight="fill" className="text-[#6EB7FF]" />
                  ) : pot.category === "data" ? (
                    <WifiHigh size={12} weight="bold" className="text-amber-300" />
                  ) : (
                    <Bank size={12} weight="bold" className="text-emerald-300" />
                  )}
                  <span>{pot.category}</span>
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
                    pot.status === "fulfilled"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : pot.status === "refunded" || pot.status === "failed"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-white/12 text-white/90"
                  }`}
                >
                  {pot.status}
                </span>
                <span className="text-xs text-white/60">{pot.hostelOrArea}</span>
              </div>

              <h1 className="font-display mt-4 text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                {pot.title}
              </h1>
              <p className="mt-1 text-xs text-white/60">
                Organized by {pot.creatorName} · Created{" "}
                {formatRelativeTime(pot.createdAt)}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <div className="font-display tabular-nums text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                {formatNgn(pot.collectedAmount)}
              </div>
              <div className="font-mono text-xs text-white/60">
                of {formatNgn(pot.targetAmount)} ({pct}%)
              </div>
            </div>
          </div>

          <div className="mt-7">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  pot.status === "fulfilled"
                    ? "bg-emerald-400"
                    : pot.status === "refunded"
                      ? "bg-rose-400"
                      : "bg-white"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between font-mono text-xs text-white/65">
              <span>
                {paidCount} of {contributions.length} roommates cleared
              </span>
              <span>
                {pot.status === "fulfilled"
                  ? "Target reached & fulfilled"
                  : pot.status === "refunded"
                    ? "Cancelled & refunded"
                    : `${formatNgn(remaining)} remaining`}
              </span>
            </div>
          </div>

          {/* Verified Fulfillment Target */}
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck size={15} weight="fill" />
              <span>Verified Payment Destination</span>
            </div>

            {pot.electricityDetails && (
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-white/50">Provider</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.electricityDetails.providerName}
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Meter Number</div>
                  <div className="mt-0.5 font-mono font-semibold text-white">
                    {pot.electricityDetails.meterNumber} (
                    {pot.electricityDetails.meterType})
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Meter Holder</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.electricityDetails.customerName}
                  </div>
                </div>
              </div>
            )}

            {pot.dataDetails && (
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-white/50">Network</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.dataDetails.providerName}
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Bundle Plan</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.dataDetails.planName}
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Router / SIM Number</div>
                  <div className="mt-0.5 font-mono font-semibold text-white">
                    {pot.dataDetails.phoneNumber}
                  </div>
                </div>
              </div>
            )}

            {pot.payoutDetails && (
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-white/50">Recipient Bank</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.payoutDetails.bankName}
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Account Number</div>
                  <div className="mt-0.5 font-mono font-semibold text-white">
                    {pot.payoutDetails.accountNumber}
                  </div>
                </div>
                <div>
                  <div className="text-white/50">Verified Account Name</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {pot.payoutDetails.accountName}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Fulfillment Receipt / Electricity Token */}
        {pot.fulfillment && (
          <section className="mt-6 rounded-[24px] border border-[#0B7A43]/20 bg-[#E7F7EE] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0B7A43]">
                <Receipt size={18} weight="fill" />
                <span className="font-display text-sm font-bold">
                  Auto-Fulfillment Complete
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#0B7A43]">
                {pot.fulfillment.mode === "live_novac"
                  ? "Confirmed"
                  : "Test Mode"}
              </span>
            </div>

            {pot.fulfillment.token && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
                <div>
                  <div className="text-xs font-medium text-[#656B72]">
                    Prepaid Meter Token{" "}
                    {pot.fulfillment.units ? `· ${pot.fulfillment.units}` : ""}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tracking-wider text-[#191C1F]">
                    {pot.fulfillment.token}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText("token", pot.fulfillment?.token ?? "")
                  }
                  className="rumi-pill-dark px-5 py-2.5 text-xs"
                >
                  {copiedLabel === "token" ? (
                    <Check size={14} weight="bold" />
                  ) : (
                    <Copy size={14} weight="bold" />
                  )}
                  <span>
                    {copiedLabel === "token" ? "Token Copied" : "Copy Token"}
                  </span>
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B7A43]">
              <span>{pot.fulfillment.providerMessage}</span>
              <span className="font-mono text-[11px]">
                REF: {pot.fulfillment.reference}
              </span>
            </div>
          </section>
        )}

        {/* Roommate Contributions Ledger */}
        <section className="rumi-surface mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-5">
            <div>
              <h2 className="font-display text-base font-bold text-[#191C1F]">
                Roommate Shares
              </h2>
              <p className="mt-0.5 text-xs text-[#656B72]">
                Pay via Card, Bank Transfer, OPay, PalmPay, or USSD.
              </p>
            </div>
            <span className="rounded-full bg-[#F5F6F8] px-3 py-1 font-mono text-xs font-semibold text-[#191C1F]">
              {paidCount}/{contributions.length} paid
            </span>
          </div>

          <div className="divide-y divide-black/[0.06]">
            {contributions.map((c) => (
              <div
                key={c._id}
                className="flex flex-col justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-display text-sm font-bold text-[#191C1F]">
                      {c.roommateName}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        c.status === "paid"
                          ? "bg-[#E7F7EE] text-[#0B7A43]"
                          : c.status === "initiated"
                            ? "bg-[#E8F3FF] text-[#0075EB]"
                            : c.status === "refunded" || c.status === "failed"
                              ? "bg-[#FDECEC] text-[#B42318]"
                              : "bg-[#FFF5DF] text-[#9A5B00]"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#656B72]">
                    {c.roommateEmail}
                    {c.novacChannel ? ` · Paid via ${c.novacChannel}` : ""}
                    {c.refundReference ? ` · Refund ${c.refundReference}` : ""}
                  </div>
                  {c.transactionReference && (
                    <div className="mt-0.5 font-mono text-[11px] text-[#656B72]">
                      REF: {c.transactionReference}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-display tabular-nums text-base font-bold text-[#191C1F]">
                    {formatNgn(c.expectedAmount)}
                  </span>

                  {c.status === "paid" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F7EE] px-4 py-2 text-xs font-semibold text-[#0B7A43]">
                      <CheckCircle size={15} weight="fill" />
                      <span>Cleared</span>
                    </span>
                  ) : pot.status === "collecting" ? (
                    <div className="flex items-center gap-2">
                      {c.status === "initiated" && c.transactionReference && (
                        <button
                          type="button"
                          disabled={verifyingRef === c.transactionReference}
                          onClick={() =>
                            handleManualVerify(c.transactionReference!)
                          }
                          className="rumi-pill-outline px-3.5 py-2 text-xs"
                        >
                          <ArrowsClockwise size={13} weight="bold" />
                          <span>
                            {verifyingRef === c.transactionReference
                              ? "Checking..."
                              : "Verify"}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={payingId === c._id}
                        onClick={() => handlePayShare(c._id)}
                        className="rumi-pill-dark px-5 py-2 text-xs"
                      >
                        {payingId === c._id
                          ? "Redirecting..."
                          : `Pay ${formatNgn(c.expectedAmount)}`}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Secondary Row: Virtual Account & Refund Controls */}
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="rumi-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Direct Bank Transfer
              </h3>
              <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[10px] font-semibold text-[#525860]">
                Dedicated NGN Account
              </span>
            </div>

            {pot.virtualAccount ? (
              <div className="mt-4 rounded-2xl bg-[#F5F6F8] p-4">
                <div className="text-xs text-[#656B72]">
                  {pot.virtualAccount.bankName}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-xl font-bold text-[#191C1F]">
                    {pot.virtualAccount.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText("va", pot.virtualAccount?.accountNumber ?? "")
                    }
                    className="rumi-pill-outline px-3 py-1.5 text-xs"
                  >
                    {copiedLabel === "va" ? (
                      <Check size={13} weight="bold" className="text-[#0B7A43]" />
                    ) : (
                      <Copy size={13} weight="bold" />
                    )}
                    <span>{copiedLabel === "va" ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className="mt-1 text-xs text-[#656B72]">
                  {pot.virtualAccount.accountName}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-xs leading-relaxed text-[#656B72]">
                  Generate a dedicated NGN account number for this pot so
                  roommates can transfer straight from OPay, PalmPay, or any
                  bank app.
                </p>
                <button
                  type="button"
                  disabled={creatingVa || pot.status !== "collecting"}
                  onClick={handleCreateVirtualAccount}
                  className="rumi-pill-outline mt-4 px-5 py-2.5 text-xs disabled:opacity-40"
                >
                  {creatingVa
                    ? "Provisioning Account..."
                    : "Provision Dedicated NGN Account"}
                </button>
              </div>
            )}
          </div>

          <div className="rumi-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Group Safety &amp; Refunds
              </h3>
              <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[10px] font-semibold text-[#525860]">
                Protected
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#656B72]">
              If roommates cancel before the pot hits 100%, one tap automatically
              refunds everyone who already paid.
            </p>
            <button
              type="button"
              disabled={refunding || pot.status !== "collecting"}
              onClick={handleCancelAndRefund}
              className="mt-4 inline-flex items-center justify-center rounded-full bg-[#FDECEC] px-5 py-2.5 font-display text-xs font-semibold text-[#B42318] transition hover:bg-[#FAD4D4] disabled:opacity-40"
            >
              {refunding
                ? "Processing Refunds..."
                : "Cancel Pot & Refund Everyone"}
            </button>
          </div>
        </div>

        {/* Pot Activity History */}
        {potLogs && potLogs.length > 0 && (
          <section className="rumi-surface mt-6 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Pot Activity
              </h3>
              <span className="text-xs text-[#656B72]">
                {potLogs.length} updates
              </span>
            </div>
            <div className="space-y-2">
              {potLogs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F6F8] px-4 py-3 text-xs"
                >
                  <span className="text-[#191C1F]">{log.summary}</span>
                  <span className="text-[11px] text-[#656B72]">
                    {formatRelativeTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
