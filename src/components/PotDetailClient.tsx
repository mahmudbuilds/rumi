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
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { formatNgn, formatRelativeTime } from "@/lib/format";

export function PotDetailClient({ slug }: { slug: string }) {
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
      <div className="mx-auto max-w-4xl px-5 py-16 sm:px-6">
        <div className="rumi-card h-56 animate-pulse p-8" />
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-20 text-center sm:px-6">
        <h1 className="font-serif text-3xl text-[#111111]">Pot not found.</h1>
        <p className="mt-2 text-sm text-[#787774]">
          This share link may be invalid or no longer exists.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-[6px] bg-[#111111] px-4 py-2 text-xs font-medium text-[#FFFFFF]"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>Back to Rumi</span>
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
        setActionError(json.error || "Could not start Novac checkout.");
      } else if (json.paymentRedirectUrl) {
        window.location.href = json.paymentRedirectUrl;
      }
    } catch {
      setActionError("Network error while initiating Novac checkout.");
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
          `Verified reference ${transactionReference} via Novac server API.`,
        );
      } else {
        setActionError(
          `Novac currently reports status "${json.status}" for ${transactionReference}.`,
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
          `Pot cancelled. Triggered Novac refunds for ${json.refundedCount} paid contributor(s).`,
        );
      }
    } catch {
      setActionError("Network error while initiating refunds.");
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-5 pb-28 pt-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#787774] transition hover:text-[#111111]"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>All OAU Pots</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => copyText("link", shareUrl)}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#111111] transition hover:border-[#D4D4D0]"
          >
            {copiedLabel === "link" ? (
              <Check size={13} weight="bold" className="text-[#346538]" />
            ) : (
              <Copy size={13} weight="bold" />
            )}
            <span>{copiedLabel === "link" ? "Link Copied" : "Copy Link"}</span>
          </button>

          <a
            href={`https://wa.me/?text=${whatsappText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111111] px-3 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#333333]"
          >
            <ShareNetwork size={13} weight="bold" />
            <span>Share on WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Callback Status Banners */}
      {paymentParam === "verified" && (
        <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#EDF3EC] px-4 py-3 text-xs text-[#346538]">
          <CheckCircle size={16} weight="fill" className="shrink-0" />
          <span>
            Payment verified server-side via Novac
            {refParam ? ` (${refParam})` : ""}. Pot progress updated live.
          </span>
        </div>
      )}

      {paymentParam === "pending" && (
        <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#FBF3DB] px-4 py-3 text-xs text-[#956400]">
          <Clock size={16} weight="bold" className="shrink-0" />
          <span>
            Payment is still confirming with Novac
            {refParam ? ` (${refParam})` : ""}. This screen will update
            automatically once Novac sends the webhook.
          </span>
        </div>
      )}

      {paymentParam === "failed" && (
        <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#FDEBEC] px-4 py-3 text-xs text-[#9F2F2D]">
          <WarningCircle size={16} weight="bold" className="shrink-0" />
          <span>
            Novac reported the checkout attempt did not succeed. You can retry
            your share below.
          </span>
        </div>
      )}

      {actionError && (
        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#FDEBEC] px-4 py-3 text-xs text-[#9F2F2D]">
          <WarningCircle size={16} weight="bold" className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#EDF3EC] px-4 py-3 text-xs text-[#346538]">
          <CheckCircle size={16} weight="fill" className="shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Pot Summary Header Card */}
      <section className="rumi-card mt-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E1F3FE] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#1F6C9F]">
                {pot.category === "electricity" ? (
                  <Lightning size={11} weight="fill" />
                ) : pot.category === "data" ? (
                  <WifiHigh size={11} weight="bold" />
                ) : (
                  <Bank size={11} weight="bold" />
                )}
                {pot.category}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
                  pot.status === "fulfilled"
                    ? "bg-[#EDF3EC] text-[#346538]"
                    : pot.status === "refunded" || pot.status === "failed"
                      ? "bg-[#FDEBEC] text-[#9F2F2D]"
                      : "bg-[#FBF3DB] text-[#956400]"
                }`}
              >
                {pot.status}
              </span>
              <span className="text-xs text-[#787774]">
                {pot.hostelOrArea}
              </span>
            </div>

            <h1 className="mt-3 font-serif text-3xl tracking-[-0.02em] text-[#111111] sm:text-4xl">
              {pot.title}
            </h1>
            <p className="mt-1 text-xs text-[#787774]">
              Organized by {pot.creatorName} • Created{" "}
              {formatRelativeTime(pot.createdAt)}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <div className="font-mono text-2xl font-semibold tracking-tight text-[#111111]">
              {formatNgn(pot.collectedAmount)}
            </div>
            <div className="font-mono text-xs text-[#787774]">
              of {formatNgn(pot.targetAmount)} ({pct}%)
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-6">
          <div className="h-2.5 w-full overflow-hidden rounded-[4px] bg-[#F1F0EC]">
            <div
              className={`h-full transition-all duration-500 ${
                pot.status === "fulfilled"
                  ? "bg-[#346538]"
                  : pot.status === "refunded"
                    ? "bg-[#9F2F2D]"
                    : "bg-[#111111]"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between font-mono text-[11px] text-[#787774]">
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

        {/* Verified Destination Metadata */}
        <div className="mt-6 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-4">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            <ShieldCheck size={13} weight="bold" className="text-[#346538]" />
            <span>Verified Fulfillment Target</span>
          </div>

          {pot.electricityDetails && (
            <div className="grid gap-2 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[#787774]">Provider</div>
                <div className="font-medium text-[#111111]">
                  {pot.electricityDetails.providerName}
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Meter Number</div>
                <div className="font-mono font-medium text-[#111111]">
                  {pot.electricityDetails.meterNumber} (
                  {pot.electricityDetails.meterType})
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Meter Holder</div>
                <div className="font-medium text-[#111111]">
                  {pot.electricityDetails.customerName}
                </div>
              </div>
            </div>
          )}

          {pot.dataDetails && (
            <div className="grid gap-2 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[#787774]">Network</div>
                <div className="font-medium text-[#111111]">
                  {pot.dataDetails.providerName}
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Bundle Plan</div>
                <div className="font-medium text-[#111111]">
                  {pot.dataDetails.planName}
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Router / SIM Number</div>
                <div className="font-mono font-medium text-[#111111]">
                  {pot.dataDetails.phoneNumber}
                </div>
              </div>
            </div>
          )}

          {pot.payoutDetails && (
            <div className="grid gap-2 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[#787774]">Recipient Bank</div>
                <div className="font-medium text-[#111111]">
                  {pot.payoutDetails.bankName}
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Account Number</div>
                <div className="font-mono font-medium text-[#111111]">
                  {pot.payoutDetails.accountNumber}
                </div>
              </div>
              <div>
                <div className="text-[#787774]">Verified Account Name</div>
                <div className="font-medium text-[#111111]">
                  {pot.payoutDetails.accountName}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Fulfillment Receipt / Electricity Token Card */}
      {pot.fulfillment && (
        <section className="rumi-card mt-6 border-[#346538]/30 bg-[#EDF3EC]/60 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#346538]">
              <Receipt size={18} weight="fill" />
              <span className="text-xs font-semibold uppercase tracking-[0.06em]">
                Auto-Fulfillment Complete
              </span>
            </div>
            <span className="rounded-full bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[10px] text-[#346538]">
              {pot.fulfillment.mode === "live_novac"
                ? "Novac Live API"
                : "Novac Sandbox Mode"}
            </span>
          </div>

          {pot.fulfillment.token && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#EAEAEA] bg-[#FFFFFF] p-4">
              <div>
                <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#787774]">
                  Prepaid Meter Token{" "}
                  {pot.fulfillment.units ? `• ${pot.fulfillment.units}` : ""}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tracking-wider text-[#111111] sm:text-2xl">
                  {pot.fulfillment.token}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText("token", pot.fulfillment?.token ?? "")
                }
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111111] px-3.5 py-2 text-xs font-medium text-[#FFFFFF]"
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#346538]">
            <span>{pot.fulfillment.providerMessage}</span>
            <span className="font-mono text-[11px]">
              REF: {pot.fulfillment.reference}
            </span>
          </div>
        </section>
      )}

      {/* Roommate Contributions Ledger */}
      <section className="rumi-card mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#111111]">
              Roommate Shares
            </h2>
            <p className="text-xs text-[#787774]">
              Pay via Card, Bank Transfer, OPay, PalmPay, or USSD on Novac
              Checkout.
            </p>
          </div>
          <span className="font-mono text-xs text-[#787774]">
            {paidCount}/{contributions.length} paid
          </span>
        </div>

        <div className="divide-y divide-[#EAEAEA]">
          {contributions.map((c) => (
            <div
              key={c._id}
              className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[#111111]">
                    {c.roommateName}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
                      c.status === "paid"
                        ? "bg-[#EDF3EC] text-[#346538]"
                        : c.status === "initiated"
                          ? "bg-[#E1F3FE] text-[#1F6C9F]"
                          : c.status === "refunded" || c.status === "failed"
                            ? "bg-[#FDEBEC] text-[#9F2F2D]"
                            : "bg-[#FBF3DB] text-[#956400]"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-[#787774]">
                  {c.roommateEmail}
                  {c.novacChannel ? ` • Paid via ${c.novacChannel}` : ""}
                  {c.refundReference ? ` • Refund ${c.refundReference}` : ""}
                </div>
                {c.transactionReference && (
                  <div className="mt-0.5 font-mono text-[10px] text-[#787774]">
                    REF: {c.transactionReference}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-semibold text-[#111111]">
                  {formatNgn(c.expectedAmount)}
                </span>

                {c.status === "paid" ? (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#EDF3EC] px-3 py-1.5 text-xs font-medium text-[#346538]">
                    <CheckCircle size={14} weight="fill" />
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
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#111111] transition hover:border-[#D4D4D0]"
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
                      className="rounded-[6px] bg-[#111111] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#333333] active:scale-[0.98] disabled:opacity-50"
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

      {/* Secondary Row: Dedicated Virtual Account + Cancel/Refund Controls */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rumi-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Direct Bank Transfer Option
            </span>
            <span className="font-mono text-[10px] text-[#787774]">
              POST /api/v1/virtual-account
            </span>
          </div>

          {pot.virtualAccount ? (
            <div className="mt-4 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-4">
              <div className="text-xs text-[#787774]">
                {pot.virtualAccount.bankName}
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-mono text-lg font-semibold text-[#111111]">
                  {pot.virtualAccount.accountNumber}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText("va", pot.virtualAccount?.accountNumber ?? "")
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#111111]"
                >
                  {copiedLabel === "va" ? (
                    <Check size={12} weight="bold" className="text-[#346538]" />
                  ) : (
                    <Copy size={12} weight="bold" />
                  )}
                  <span>{copiedLabel === "va" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="mt-1 text-[11px] text-[#787774]">
                {pot.virtualAccount.accountName}
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-xs text-[#787774]">
                Generate a dedicated NGN Virtual Account via Novac so roommates
                can transfer directly from OPay, PalmPay, or any bank app.
              </p>
              <button
                type="button"
                disabled={creatingVa || pot.status !== "collecting"}
                onClick={handleCreateVirtualAccount}
                className="mt-4 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#111111] transition hover:border-[#111111] disabled:opacity-40"
              >
                {creatingVa
                  ? "Provisioning Account..."
                  : "Provision Dedicated NGN Account"}
              </button>
            </div>
          )}
        </div>

        <div className="rumi-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Group Safety &amp; Refunds
            </span>
            <span className="font-mono text-[10px] text-[#787774]">
              POST /api/v1/refund
            </span>
          </div>
          <p className="mt-3 text-xs text-[#787774]">
            If roommates decide not to proceed before the pot hits 100%, cancel
            the pot to trigger automatic Novac refunds for every cleared
            contributor.
          </p>
          <button
            type="button"
            disabled={refunding || pot.status !== "collecting"}
            onClick={handleCancelAndRefund}
            className="mt-4 rounded-[6px] border border-[#FDEBEC] bg-[#FDEBEC] px-3.5 py-2 text-xs font-medium text-[#9F2F2D] transition hover:border-[#9F2F2D]/30 disabled:opacity-40"
          >
            {refunding
              ? "Issuing Novac Refunds..."
              : "Cancel Pot & Refund Contributors"}
          </button>
        </div>
      </div>

      {/* Pot-Scoped Audit Trail */}
      {potLogs && potLogs.length > 0 && (
        <section className="rumi-card mt-6 p-6">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Pot Novac Verification Trail
            </span>
            <span className="font-mono text-[11px] text-[#787774]">
              {potLogs.length} verified events
            </span>
          </div>
          <div className="space-y-2">
            {potLogs.map((log) => (
              <div
                key={log._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono text-[11px] font-medium text-[#111111]">
                    {log.endpoint}
                  </span>
                  <span className="mx-2 text-[#D4D4D0]">•</span>
                  <span className="text-[#787774]">{log.summary}</span>
                </div>
                <span className="font-mono text-[10px] text-[#787774]">
                  {formatRelativeTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
