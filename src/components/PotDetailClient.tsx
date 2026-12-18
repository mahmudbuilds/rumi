"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { motion } from "motion/react";
import {
  Archive,
  ArrowLeft,
  ArrowSquareOut,
  ArrowsClockwise,
  Bank,
  BellRinging,
  Check,
  CheckCircle,
  Clock,
  Copy,
  DownloadSimple,
  HouseLine,
  Lightning,
  LockKey,
  QrCode,
  Receipt,
  ShareNetwork,
  ShieldCheck,
  Trash,
  UserPlus,
  WarningCircle,
  WhatsappLogo,
  WifiHigh,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import { copyTextSafely } from "@/lib/clipboard";
import { useTransactionHaptics } from "@/lib/useTransactionHaptics";
import {
  useConvexConfigured,
  useConvexViewerSession,
} from "./ConvexClientProvider";
import { PotQrModal } from "./PotQrModal";
import { ReceiptModal, type ReceiptData } from "./ReceiptModal";
import { ReminderModal, type ReminderTarget } from "./ReminderModal";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const ACTIVE_CHECKOUT_TTL_MS = 30 * 60 * 1000;
const PAYMENT_CHANNEL_NAME = "rumi-payment-events";
const subscribeNoop = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "";

interface ActiveCheckout {
  reference: string;
  checkoutUrl?: string;
  startedAt: number;
}

function getCheckoutStorageKey(slug: string): string {
  return `rumi_active_checkout:${slug}`;
}

function readStoredCheckout(slug: string): ActiveCheckout | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(getCheckoutStorageKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveCheckout>;
    if (
      typeof parsed.reference !== "string" ||
      !parsed.reference.trim() ||
      typeof parsed.startedAt !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.startedAt > ACTIVE_CHECKOUT_TTL_MS) {
      window.sessionStorage.removeItem(getCheckoutStorageKey(slug));
      return null;
    }
    return {
      reference: parsed.reference.trim(),
      checkoutUrl:
        typeof parsed.checkoutUrl === "string" ? parsed.checkoutUrl : undefined,
      startedAt: parsed.startedAt,
    };
  } catch {
    return null;
  }
}

function writeStoredCheckout(slug: string, value: ActiveCheckout | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getCheckoutStorageKey(slug);
    if (!value) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function PotDetailClient({ slug }: { slug: string }) {
  const convexConfigured = useConvexConfigured();

  if (!convexConfigured) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 pb-28 text-center">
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
        <Link href="/pots" className="rumi-pill-dark mt-6 px-6 py-3 text-sm">
          <ArrowLeft size={15} weight="bold" />
          <span>Back to Pots</span>
        </Link>
      </div>
    );
  }

  return <PotDetailContent slug={slug} />;
}

function PotDetailContent({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paymentParam = searchParams.get("payment");
  const refParam = searchParams.get("ref");
  const fromCheckoutParam = searchParams.get("from_checkout") === "1";
  const createdParam = searchParams.get("created") === "1";
  const { isSignedIn } = useAuth();
  const { viewerToken, isSessionReady } = useConvexViewerSession();

  const data = useQuery(
    api.pots.getBySlug,
    isSessionReady
      ? { slug, ...(viewerToken ? { viewerToken } : {}) }
      : "skip",
  );
  const potId = data?.pot._id;
  const potLogs = useQuery(
    api.audit.listByPot,
    potId && isSessionReady && viewerToken
      ? { potId, viewerToken, limit: 25 }
      : "skip",
  );

  const origin = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin,
  );

  const [payingId, setPayingId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [activeCheckout, setActiveCheckout] = useState<ActiveCheckout | null>(
    null,
  );
  const [pendingCheckout, setPendingCheckout] = useState<{
    contributionId: string;
    amount: number;
    roommateName: string;
    transactionReference: string;
    paymentRedirectUrl: string;
  } | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<
    "PWBT" | "CARD" | "USSD" | "OPAY" | "PALMPAY"
  >("PWBT");
  const [selectedBank, setSelectedBank] = useState("GTBank");
  const [accountNumber, setAccountNumber] = useState("");
  const [dismissedCheckoutRef, setDismissedCheckoutRef] = useState<
    string | null
  >(null);
  const [retryingFulfillment, setRetryingFulfillment] = useState(false);
  const [creatingVa, setCreatingVa] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dismissShareCard, setDismissShareCard] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);
  const [reminderState, setReminderState] = useState<{
    open: boolean;
    remindAll: boolean;
    targets: ReminderTarget[];
  }>({ open: false, remindAll: false, targets: [] });
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  const { vibrateSuccess } = useTransactionHaptics();
  const vibratedRedirectRef = useRef<string | null>(null);
  const checkoutWinRef = useRef<Window | null>(null);
  const autoVerifiedRefsRef = useRef<Set<string>>(new Set());
  const prevPotSnapshotRef = useRef<{
    paidCount: number;
    status: string;
  } | null>(null);

  const candidateCheckout = useMemo<ActiveCheckout | null>(() => {
    if (paymentParam === "verified") return null;
    if (activeCheckout) return activeCheckout;
    if (paymentParam === "pending" && refParam) {
      return { reference: refParam, startedAt: 0 };
    }
    return null;
  }, [paymentParam, activeCheckout, refParam]);

  const isCandidatePaid = Boolean(
    candidateCheckout &&
      data?.contributions.some(
        (c) =>
          c.transactionReference === candidateCheckout.reference &&
          c.status === "paid",
      ),
  );

  const effectiveActiveCheckout = useMemo<ActiveCheckout | null>(() => {
    if (!candidateCheckout) return null;
    if (isCandidatePaid) return null;
    if (dismissedCheckoutRef === candidateCheckout.reference) return null;
    return candidateCheckout;
  }, [candidateCheckout, isCandidatePaid, dismissedCheckoutRef]);

  const closeCheckoutWindow = useCallback(
    (reference: string) => {
      writeStoredCheckout(slug, null);

      if (vibratedRedirectRef.current !== reference) {
        vibratedRedirectRef.current = reference;
        vibrateSuccess();
      }

      const checkoutWin = checkoutWinRef.current;
      checkoutWinRef.current = null;
      if (checkoutWin && !checkoutWin.closed) {
        const verifiedUrl = `${window.location.origin}/pot/${slug}?payment=verified&ref=${encodeURIComponent(reference)}`;
        try {
          checkoutWin.close();
        } catch {
          // Ignore close restriction; fallback redirect runs below
        }
        try {
          window.focus();
        } catch {
          // Ignore focus restriction
        }
        window.setTimeout(() => {
          try {
            if (!checkoutWin.closed) {
              checkoutWin.location.href = verifiedUrl;
            }
          } catch {
            // Tab already closed or inaccessible
          }
        }, 250);
      }
    },
    [slug, vibrateSuccess],
  );

  const finalizeVerifiedCheckout = useCallback(
    (reference: string, showBanner = true) => {
      closeCheckoutWindow(reference);
      setActiveCheckout((current) =>
        current && current.reference === reference ? null : current,
      );

      if (showBanner) {
        setActionError(null);
        setActionSuccess(
          `Payment ${reference} confirmed. Your pot balance is up to date.`,
        );
      }
    },
    [closeCheckoutWindow],
  );

  // Vibrate, notify opener tab, and close duplicate callback tab when returning from verified Novac checkout
  useEffect(() => {
    if (paymentParam !== "verified") return;
    writeStoredCheckout(slug, null);
    const key = refParam || "verified";
    if (vibratedRedirectRef.current !== key) {
      vibratedRedirectRef.current = key;
      vibrateSuccess();
    }

    if (typeof BroadcastChannel !== "undefined" && refParam) {
      try {
        const channel = new BroadcastChannel(PAYMENT_CHANNEL_NAME);
        channel.postMessage({
          type: "payment_verified",
          slug,
          reference: refParam,
        });
        channel.close();
      } catch {
        // Ignore BroadcastChannel errors in restricted contexts
      }
    }

    // If this callback landed in a child tab opened by Rumi, return focus to the original pot tab
    if (fromCheckoutParam && typeof window !== "undefined") {
      try {
        if (window.opener && window.opener !== window && !window.opener.closed) {
          window.opener.focus();
          window.close();
        }
      } catch {
        // Stay on this verified pot page if browser blocks closing
      }
    }
  }, [paymentParam, refParam, fromCheckoutParam, slug, vibrateSuccess]);

  // Listen for verification broadcasts from a Novac callback tab
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(PAYMENT_CHANNEL_NAME);
      channel.onmessage = (
        event: MessageEvent<{
          type?: string;
          slug?: string;
          reference?: string;
        }>,
      ) => {
        if (
          event.data?.type === "payment_verified" &&
          event.data.slug === slug &&
          event.data.reference
        ) {
          finalizeVerifiedCheckout(event.data.reference, true);
        }
      };
    } catch {
      return;
    }
    return () => {
      channel?.close();
    };
  }, [slug, finalizeVerifiedCheckout]);

  // Vibrate on live Convex updates and immediately close Novac tab when cleared via webhook/callback
  useEffect(() => {
    if (!data) return;
    const livePaidCount = data.contributions.filter(
      (c) => c.status === "paid",
    ).length;
    const liveStatus = data.pot.status;
    const prev = prevPotSnapshotRef.current;

    if (prev) {
      const paymentCleared = livePaidCount > prev.paidCount;
      const potFulfilled =
        liveStatus === "fulfilled" && prev.status !== "fulfilled";
      if (paymentCleared || potFulfilled) {
        vibrateSuccess();
      }
    }

    prevPotSnapshotRef.current = {
      paidCount: livePaidCount,
      status: liveStatus,
    };

    if (candidateCheckout && isCandidatePaid) {
      closeCheckoutWindow(candidateCheckout.reference);
    }
  }, [
    data,
    candidateCheckout,
    isCandidatePaid,
    vibrateSuccess,
    closeCheckoutWindow,
  ]);

  // Automatically poll Novac server-side verification while a checkout is active
  // AND immediately re-verify on tab focus / visibility / back-button restore
  useEffect(() => {
    if (!isSignedIn || !effectiveActiveCheckout?.reference) return;
    const targetRef = effectiveActiveCheckout.reference;
    const pollStart = effectiveActiveCheckout.startedAt || Date.now();
    const maxPollWindowMs = 15 * 60 * 1000;

    let cancelled = false;
    let inFlight = false;

    const runAutoCheck = async () => {
      if (cancelled || inFlight) return;
      if (Date.now() - pollStart > maxPollWindowMs) {
        writeStoredCheckout(slug, null);
        setActiveCheckout((current) =>
          current?.reference === targetRef ? null : current,
        );
        return;
      }

      inFlight = true;
      try {
        const res = await fetch(`/api/pots/${slug}/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transactionReference: targetRef,
            source: "auto",
          }),
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          verified?: boolean;
          status?: string;
        };
        if (cancelled) return;
        if (json.verified) {
          finalizeVerifiedCheckout(targetRef, true);
        }
      } catch {
        // Ignore transient network errors; next poll will retry
      } finally {
        inFlight = false;
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runAutoCheck();
    }, 1500);
    const intervalId = window.setInterval(() => {
      void runAutoCheck();
    }, 2500);

    const onReturnCheck = () => {
      if (
        document.visibilityState === "visible" ||
        document.visibilityState === undefined
      ) {
        void runAutoCheck();
      }
    };

    window.addEventListener("focus", onReturnCheck);
    window.addEventListener("pageshow", onReturnCheck);
    document.addEventListener("visibilitychange", onReturnCheck);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onReturnCheck);
      window.removeEventListener("pageshow", onReturnCheck);
      document.removeEventListener("visibilitychange", onReturnCheck);
    };
  }, [isSignedIn, effectiveActiveCheckout, slug, finalizeVerifiedCheckout]);

  // Resume sessionStorage checkout on back-navigation (bfcache restore) if same-tab fallback occurred
  useEffect(() => {
    const onPageShow = () => {
      const stored = readStoredCheckout(slug);
      if (stored) {
        setActiveCheckout((current) => current ?? stored);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [slug]);

  // Auto-verify any previously initiated contribution on this pot when the user opens or returns to the page
  useEffect(() => {
    if (!isSignedIn || !data || data.pot.status !== "collecting") return;

    const organizerMatch = data.viewerRole.isOrganizer;

    const initiatedRefs = data.contributions
      .filter((c) => {
        if (c.status !== "initiated" || !c.transactionReference) return false;
        if (effectiveActiveCheckout?.reference === c.transactionReference)
          return false;
        if (autoVerifiedRefsRef.current.has(c.transactionReference)) {
          return false;
        }
        return c.isCurrentUser || organizerMatch;
      })
      .map((c) => c.transactionReference!);

    if (initiatedRefs.length === 0) return;

    let cancelled = false;
    for (const ref of initiatedRefs) {
      autoVerifiedRefsRef.current.add(ref);
      void (async () => {
        try {
          const res = await fetch(`/api/pots/${slug}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transactionReference: ref,
              source: "auto",
            }),
          });
          if (!res.ok || cancelled) return;
          const json = (await res.json()) as { verified?: boolean };
          if (!cancelled && json.verified) {
            finalizeVerifiedCheckout(ref, true);
          }
        } catch {
          // Allow manual verification fallback if network fails
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [
    isSignedIn,
    data,
    slug,
    effectiveActiveCheckout?.reference,
    finalizeVerifiedCheckout,
  ]);

  const copyText = async (label: string, text: string) => {
    const ok = await copyTextSafely(text);
    if (!ok) {
      setActionError(
        "Could not copy automatically. Please select and copy the text manually.",
      );
      return;
    }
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

  const { pot, contributions, viewerRole } = data;
  const pct =
    pot.targetAmount > 0
      ? Math.min(
          100,
          Math.round((pot.collectedAmount / pot.targetAmount) * 100),
        )
      : 0;
  const remaining = Math.max(0, pot.targetAmount - pot.collectedAmount);
  const paidCount = contributions.filter((c) => c.status === "paid").length;
  const unpaidContributions = contributions.filter(
    (c) => c.status !== "paid" && c.status !== "refunded",
  );
  const openSlotsCount = contributions.filter((c) => c.isOpenSlot).length;

  const isOrganizer = viewerRole.isOrganizer;
  const isParticipant = viewerRole.isParticipant;
  const canSendReminders =
    pot.status === "collecting" &&
    unpaidContributions.length > 0 &&
    (isOrganizer || isParticipant);
  const potPath = `/pot/${pot.slug}`;
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(potPath)}`;
  const signUpHref = `/sign-up?redirect_url=${encodeURIComponent(potPath)}`;

  const shareUrl = origin ? `${origin}/pot/${pot.slug}` : `/pot/${pot.slug}`;

  const whatsappText = encodeURIComponent(
    pot.fulfillment?.token
      ? `${pot.title} is 100% funded on Rumi! Meter Token: ${pot.fulfillment.token} (${pot.fulfillment.units ?? ""}). View receipt: ${shareUrl}`
      : `Claim your share for "${pot.title}" (${formatNgn(pot.collectedAmount)} / ${formatNgn(pot.targetAmount)} funded) on Rumi: ${shareUrl}`,
  );

  const destinationSummary = pot.electricityDetails
    ? `${pot.electricityDetails.providerName} · Meter ${pot.electricityDetails.meterNumber} (${pot.electricityDetails.customerName})`
    : pot.dataDetails
      ? `${pot.dataDetails.providerName} · ${pot.dataDetails.planName} (${pot.dataDetails.phoneNumber})`
      : pot.payoutDetails
        ? `${pot.payoutDetails.bankName} · ${pot.payoutDetails.accountNumber} (${pot.payoutDetails.accountName})`
        : pot.title;

  const openContributionReceipt = (c: (typeof contributions)[number]) => {
    const ref = c.transactionReference || `RUMI-${c._id.slice(-8).toUpperCase()}`;
    setActiveReceipt({
      kind: "contribution",
      receiptNumber: ref,
      title: pot.title,
      subtitle: `Paid by ${c.roommateName}`,
      amount: c.paidAmount || c.expectedAmount,
      statusLabel: "Verified",
      timestamp: c.paidAt ?? pot.createdAt,
      householdName: pot.householdName,
      details: [
        { label: "Contributor", value: c.roommateName },
        ...(c.roommateEmail ? [{ label: "Email", value: c.roommateEmail }] : []),
        {
          label: "Payment Channel",
          value: c.novacChannel ? c.novacChannel.toUpperCase() : "NOVAC",
        },
        { label: "Novac Reference", value: ref, mono: true },
        { label: "Bill Category", value: pot.category.toUpperCase() },
        { label: "Destination", value: destinationSummary },
        { label: "Pot Organizer", value: pot.creatorName },
      ],
      shareUrl,
    });
  };

  const openSettlementReceipt = () => {
    if (!pot.fulfillment) return;
    const paidContribs = contributions.filter((c) => c.status === "paid");
    setActiveReceipt({
      kind: "settlement",
      receiptNumber: pot.fulfillment.reference,
      title: pot.title,
      subtitle:
        pot.fulfillment.providerMessage ||
        `Settled for ${paidContribs.length} contributors`,
      amount: pot.targetAmount,
      statusLabel:
        pot.fulfillment.mode === "live_novac" ? "Settled" : "Test Settled",
      timestamp: pot.fulfillment.completedAt,
      householdName: pot.householdName,
      token: pot.fulfillment.token,
      units: pot.fulfillment.units,
      details: [
        { label: "Fulfillment Ref", value: pot.fulfillment.reference, mono: true },
        { label: "Category", value: pot.category.toUpperCase() },
        { label: "Destination", value: destinationSummary },
        { label: "Organizer", value: pot.creatorName },
        {
          label: "Total Funded",
          value: `${formatNgn(pot.collectedAmount)} (${paidContribs.length}/${contributions.length} paid)`,
        },
      ],
      contributors: paidContribs.map((c) => ({
        name: c.roommateName,
        amount: c.paidAmount || c.expectedAmount,
        channel: c.novacChannel,
        reference: c.transactionReference,
      })),
      shareUrl,
    });
  };

  const openRemindModal = (target?: (typeof contributions)[number]) => {
    setActionError(null);
    setActionSuccess(null);
    if (target) {
      setReminderState({
        open: true,
        remindAll: false,
        targets: [
          {
            _id: target._id,
            roommateName: target.roommateName,
            expectedAmount: target.expectedAmount,
            roommateEmail: target.roommateEmail,
            roommatePhone: target.roommatePhone,
          },
        ],
      });
    } else {
      setReminderState({
        open: true,
        remindAll: true,
        targets: unpaidContributions.map((u) => ({
          _id: u._id,
          roommateName: u.roommateName,
          expectedAmount: u.expectedAmount,
          roommateEmail: u.roommateEmail,
          roommatePhone: u.roommatePhone,
        })),
      });
    }
  };

  const handleSlotAction = async (
    contributionId: Id<"contributions">,
    action: "claim" | "release",
  ) => {
    setActionError(null);
    setActionSuccess(null);
    setClaimingId(contributionId);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionId, action }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not update share slot.");
      } else if (action === "claim") {
        setActionSuccess("Share slot reserved under your account. Pay whenever you're ready.");
      } else {
        setActionSuccess("Share slot released back to open.");
      }
    } catch {
      setActionError("Network error while updating share slot.");
    } finally {
      setClaimingId(null);
    }
  };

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
      const json = (await res.json()) as {
        error?: string;
        transactionReference?: string;
        paymentRedirectUrl?: string;
      };
      if (!res.ok) {
        setActionError(json.error || "Could not start checkout.");
      } else if (json.paymentRedirectUrl) {
        const contribution = contributions.find(
          (c) => c._id === contributionId,
        );
        setSelectedPaymentMethod("PWBT");
        setPendingCheckout({
          contributionId,
          amount: contribution?.expectedAmount ?? 0,
          roommateName:
            contribution?.roommateName ||
            authUser?.fullName ||
            "Roommate",
          transactionReference: json.transactionReference || "",
          paymentRedirectUrl: json.paymentRedirectUrl,
        });
      } else {
        setActionError("Novac did not return a checkout URL.");
      }
    } catch {
      setActionError("Network error while starting checkout.");
    } finally {
      setPayingId(null);
    }
  };

  const handleConfirmTestCheckout = () => {
    if (!pendingCheckout) return;
    const { transactionReference, paymentRedirectUrl } = pendingCheckout;
    setPendingCheckout(null);

    if (transactionReference) {
      const nextCheckout: ActiveCheckout = {
        reference: transactionReference,
        checkoutUrl: paymentRedirectUrl,
        startedAt: Date.now(),
      };
      writeStoredCheckout(pot.slug, nextCheckout);
      setDismissedCheckoutRef(null);
      setActiveCheckout(nextCheckout);
    }

    const callbackUrl = transactionReference
      ? `/api/payment/callback/${encodeURIComponent(transactionReference)}`
      : paymentRedirectUrl;
    window.location.href = callbackUrl;
  };

  const handleManualVerify = async (transactionReference: string) => {
    setActionError(null);
    setActionSuccess(null);
    setVerifyingRef(transactionReference);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionReference, source: "manual" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Verification failed.");
      } else if (json.verified) {
        finalizeVerifiedCheckout(transactionReference, true);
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

  const handleRetryOrSyncFulfillment = async () => {
    setActionError(null);
    setActionSuccess(null);
    setRetryingFulfillment(true);
    try {
      const res = await fetch(`/api/pots/${pot.slug}/retry`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not retry fulfillment.");
      } else if (json.fulfillment?.status === "successful") {
        vibrateSuccess();
        setActionSuccess(
          json.action === "synced"
            ? "Fulfillment confirmed by Novac."
            : "Fulfillment retried and completed successfully.",
        );
      } else if (json.fulfillment?.status === "pending") {
        setActionSuccess(
          "Fulfillment is still processing with Novac. Check back in a moment.",
        );
      } else {
        setActionError(
          json.fulfillment?.providerMessage ||
            "Fulfillment attempt failed again. Check your Novac balance or refund contributors.",
        );
      }
    } catch {
      setActionError("Network error while contacting fulfillment service.");
    } finally {
      setRetryingFulfillment(false);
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
        vibrateSuccess();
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

  const isArchived = pot.archivedAt !== undefined;
  const hasPaidContribution =
    pot.collectedAmount > 0 ||
    contributions.some((c) => c.status === "paid" || c.paidAmount > 0);
  const hasInitiatedPayment = contributions.some(
    (c) => c.status === "initiated",
  );
  const canHardDelete =
    pot.status === "collecting" &&
    !hasPaidContribution &&
    !hasInitiatedPayment &&
    !pot.virtualAccount;
  const canCancelAndRefund =
    (pot.status === "collecting" ||
      pot.status === "failed" ||
      pot.status === "refunding") &&
    hasPaidContribution;
  const canArchive =
    pot.status === "fulfilled" ||
    pot.status === "refunded" ||
    (pot.status === "failed" && !hasPaidContribution) ||
    (pot.status === "collecting" &&
      !hasPaidContribution &&
      !hasInitiatedPayment);

  const handleToggleArchive = async (nextArchived: boolean) => {
    setActionError(null);
    setActionSuccess(null);
    setArchiving(true);
    try {
      const res = await fetch(`/api/pots/${pot.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: nextArchived }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not update pot archive status.");
      } else {
        setActionSuccess(
          nextArchived
            ? "Pot archived. It is hidden from active lists, while receipts and meter tokens remain accessible."
            : "Pot restored from archive.",
        );
      }
    } catch {
      setActionError("Network error while updating pot archive status.");
    } finally {
      setArchiving(false);
    }
  };

  const handleDeletePot = async () => {
    setActionError(null);
    setActionSuccess(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/pots/${pot.slug}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not delete pot.");
        setConfirmDelete(false);
      } else {
        router.push(
          pot.householdSlug ? `/households/${pot.householdSlug}` : "/pots",
        );
      }
    } catch {
      setActionError("Network error while deleting pot.");
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-28 sm:pt-28">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <Link
            href="/pots"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#191C1F] transition-[border-color,transform] duration-150 active:scale-[0.97] [@media(hover:hover)]:hover:border-black/30"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>All Pots</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs sm:min-h-[40px] sm:px-4"
            >
              <QrCode size={14} weight="bold" />
              <span>QR Code</span>
            </button>

            <button
              type="button"
              onClick={() => copyText("link", shareUrl)}
              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs sm:min-h-[40px] sm:px-4"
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
              className="rumi-pill-dark min-h-[38px] px-3.5 py-2 text-xs sm:min-h-[40px] sm:px-4"
            >
              <ShareNetwork size={14} weight="bold" />
              <span>Share</span>
            </a>
          </div>
        </div>

        {/* Archived Notice Banner */}
        {isArchived && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white px-4 py-3.5 text-xs text-[#525860]">
            <div className="flex min-w-0 items-start gap-2.5">
              <Archive size={16} weight="bold" className="mt-0.5 shrink-0 text-[#191C1F]" />
              <span>
                <strong className="font-semibold text-[#191C1F]">
                  Archived pot.
                </strong>{" "}
                Hidden from active lists — receipts, meter tokens, and share links stay accessible.
              </span>
            </div>
            {isOrganizer && (
              <button
                type="button"
                disabled={archiving}
                onClick={() => void handleToggleArchive(false)}
                className="rumi-pill-outline min-h-[34px] shrink-0 px-3.5 py-1 text-xs"
              >
                {archiving ? "Restoring..." : "Restore Pot"}
              </button>
            )}
          </div>
        )}

        {/* Post-Create Invite Share Card */}
        {createdParam && !dismissShareCard && pot.status === "collecting" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="mt-5 rounded-[22px] border border-[#0B7A43]/20 bg-[#E7F7EE] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B7A43] text-white">
                  <UserPlus size={19} weight="bold" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-[#0B7A43] sm:text-base">
                    Pot is live — invite your flatmates
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#14532D]">
                    {openSlotsCount > 0
                      ? `Drop this link in your flat group chat so roommates can claim the ${openSlotsCount} open ${openSlotsCount === 1 ? "slot" : "slots"} and pay their share.`
                      : "Drop this link in your flat group chat so everyone can track progress and grab the receipt."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss invite banner"
                onClick={() => setDismissShareCard(true)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B7A43]/70 transition hover:bg-black/5 hover:text-[#0B7A43]"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <a
                href={`https://wa.me/?text=${whatsappText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rumi-pill-dark min-h-[42px] w-full px-5 py-2.5 text-xs sm:w-auto"
              >
                <WhatsappLogo size={16} weight="fill" />
                <span>Share to WhatsApp Group</span>
              </a>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="rumi-pill-outline min-h-[42px] w-full px-5 py-2.5 text-xs sm:w-auto"
              >
                <QrCode size={15} weight="bold" />
                <span>Generate QR Code</span>
              </button>
              <button
                type="button"
                onClick={() => copyText("invite-banner", shareUrl)}
                className="rumi-pill-outline min-h-[42px] w-full px-5 py-2.5 text-xs sm:w-auto"
              >
                {copiedLabel === "invite-banner" ? (
                  <Check size={14} weight="bold" className="text-[#0B7A43]" />
                ) : (
                  <Copy size={14} weight="bold" />
                )}
                <span>
                  {copiedLabel === "invite-banner"
                    ? "Invite Link Copied"
                    : "Copy Invite Link"}
                </span>
              </button>
            </div>
          </motion.section>
        )}

        {/* Live Active Checkout Auto-Verification Banner */}
        {effectiveActiveCheckout && (
          <div className="mt-5 rounded-2xl border border-[#0075EB]/20 bg-[#E8F3FF] px-4 py-4 text-xs text-[#1E3A5F]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <ArrowsClockwise
                  size={18}
                  weight="bold"
                  className="mt-0.5 shrink-0 animate-spin text-[#0075EB]"
                />
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-[#191C1F] sm:text-sm">
                    Verifying Novac payment automatically…
                  </div>
                  <p className="mt-0.5 break-words leading-relaxed text-[#384654]">
                    Complete payment in the Novac checkout tab (
                    <span className="font-mono font-semibold text-[#191C1F]">
                      {effectiveActiveCheckout.reference}
                    </span>
                    ). The second it clears, rumi updates this pot and returns
                    you automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss payment tracker"
                onClick={() => {
                  writeStoredCheckout(pot.slug, null);
                  setDismissedCheckoutRef(effectiveActiveCheckout.reference);
                  setActiveCheckout(null);
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#384654]/70 transition hover:bg-black/5 hover:text-[#191C1F]"
              >
                <X size={14} weight="bold" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {effectiveActiveCheckout.checkoutUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (checkoutWinRef.current && !checkoutWinRef.current.closed) {
                      checkoutWinRef.current.focus();
                    } else if (effectiveActiveCheckout.checkoutUrl) {
                      const reopened = window.open(
                        effectiveActiveCheckout.checkoutUrl,
                        "_blank",
                      );
                      if (reopened) {
                        checkoutWinRef.current = reopened;
                      } else {
                        window.location.href =
                          effectiveActiveCheckout.checkoutUrl;
                      }
                    }
                  }}
                  className="rumi-pill-dark min-h-[36px] px-4 py-1.5 text-xs"
                >
                  <ArrowSquareOut size={14} weight="bold" />
                  <span>Open Novac Checkout</span>
                </button>
              )}
              <button
                type="button"
                disabled={verifyingRef === effectiveActiveCheckout.reference}
                onClick={() =>
                  handleManualVerify(effectiveActiveCheckout.reference)
                }
                className="rumi-pill-outline min-h-[36px] bg-white px-4 py-1.5 text-xs"
              >
                <ArrowsClockwise
                  size={13}
                  weight="bold"
                  className={
                    verifyingRef === effectiveActiveCheckout.reference
                      ? "animate-spin"
                      : ""
                  }
                />
                <span>
                  {verifyingRef === effectiveActiveCheckout.reference
                    ? "Checking..."
                    : "Check Now"}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Callback Banners */}
        {paymentParam === "verified" && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">
              Payment confirmed
              {refParam ? ` (${refParam})` : ""}. Pot progress updated live.
            </span>
          </div>
        )}

        {paymentParam === "pending" && !effectiveActiveCheckout && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FFF5DF] px-4 py-3.5 text-xs font-medium text-[#9A5B00]">
            <Clock size={18} weight="bold" className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">
              Payment is confirming
              {refParam ? ` (${refParam})` : ""}. This page updates automatically
              once cleared.
            </span>
          </div>
        )}

        {paymentParam === "failed" && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3.5 text-xs font-medium text-[#B42318]">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span>
              The payment did not go through. You can retry your share below.
            </span>
          </div>
        )}

        {paymentParam === "late" && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FFF5DF] px-4 py-3.5 text-xs font-medium text-[#9A5B00]">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">
              Late payment detected
              {refParam ? ` (${refParam})` : ""}. This pot is no longer
              collecting, so the organizer should review and refund this payment
              if needed.
            </span>
          </div>
        )}

        {actionError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3.5 text-xs font-medium text-[#B42318]">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{actionSuccess}</span>
          </div>
        )}

        {/* Pot Hero Summary Card */}
        <section className="mt-5 overflow-hidden rounded-[24px] bg-[#191C1F] p-5 text-white shadow-xl sm:mt-6 sm:rounded-[28px] sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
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
                {pot.householdSlug && pot.householdName && (
                  <Link
                    href={`/households/${pot.householdSlug}`}
                    className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-white/22"
                  >
                    <HouseLine size={12} weight="fill" className="text-[#6EB7FF]" />
                    <span>{pot.householdName}</span>
                  </Link>
                )}
              </div>

              <h1 className="font-display mt-3.5 break-words text-2xl font-bold leading-tight tracking-[-0.03em] text-white sm:mt-4 sm:text-4xl">
                {pot.title}
              </h1>
              <p className="mt-1 text-xs text-white/60">
                Organized by {pot.creatorName} · Created{" "}
                {formatRelativeTime(pot.createdAt)}
              </p>
            </div>

            <div className="shrink-0 text-left sm:text-right">
              <div className="font-display tabular-nums text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                {formatNgn(pot.collectedAmount)}
              </div>
              <div className="font-mono text-xs text-white/60">
                of {formatNgn(pot.targetAmount)} ({pct}%)
              </div>
            </div>
          </div>

          <div className="mt-6 sm:mt-7">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/12">
              <motion.div
                initial={false}
                animate={{ scaleX: pct / 100 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className={`h-full w-full origin-left rounded-full ${
                  pot.status === "fulfilled"
                    ? "bg-emerald-400"
                    : pot.status === "refunded"
                      ? "bg-rose-400"
                      : "bg-white"
                }`}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-white/65">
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
                <div className="min-w-0">
                  <div className="text-white/50">Provider</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.electricityDetails.providerName}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Meter Number</div>
                  <div className="mt-0.5 break-all font-mono font-semibold text-white">
                    {pot.electricityDetails.meterNumber} (
                    {pot.electricityDetails.meterType})
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Meter Holder</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.electricityDetails.customerName}
                  </div>
                </div>
              </div>
            )}

            {pot.dataDetails && (
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <div className="text-white/50">Network</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.dataDetails.providerName}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Bundle Plan</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.dataDetails.planName}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Router / SIM Number</div>
                  <div className="mt-0.5 break-all font-mono font-semibold text-white">
                    {pot.dataDetails.phoneNumber}
                  </div>
                </div>
              </div>
            )}

            {pot.payoutDetails && (
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <div className="text-white/50">Recipient Bank</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.payoutDetails.bankName}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Account Number</div>
                  <div className="mt-0.5 break-all font-mono font-semibold text-white">
                    {pot.payoutDetails.accountNumber}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-white/50">Verified Account Name</div>
                  <div className="mt-0.5 break-words font-semibold text-white">
                    {pot.payoutDetails.accountName}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Fulfillment Receipt / Pending / Failed Status Card */}
        {pot.fulfillment && pot.fulfillment.status === "failed" ? (
          <section className="mt-5 rounded-[22px] border border-[#B42318]/20 bg-[#FDECEC] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#B42318]">
                <WarningCircle size={18} weight="fill" />
                <span className="font-display text-sm font-bold">
                  Auto-Fulfillment Needs Attention
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#B42318]">
                Failed
              </span>
            </div>

            <p className="mt-3 break-words text-xs leading-relaxed text-[#7A271A]">
              {pot.fulfillment.providerMessage ||
                "The bill purchase or transfer did not complete. All roommate contributions remain safely recorded."}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="break-all font-mono text-[11px] text-[#7A271A]">
                REF: {pot.fulfillment.reference}
              </span>
              {isOrganizer ? (
                <button
                  type="button"
                  disabled={retryingFulfillment}
                  onClick={handleRetryOrSyncFulfillment}
                  className="rumi-pill-dark min-h-[40px] px-5 py-2 text-xs disabled:opacity-40"
                >
                  <ArrowsClockwise
                    size={14}
                    weight="bold"
                    className={retryingFulfillment ? "animate-spin" : ""}
                  />
                  <span>
                    {retryingFulfillment
                      ? "Retrying Fulfillment..."
                      : "Retry Fulfillment"}
                  </span>
                </button>
              ) : (
                <span className="text-[11px] font-medium text-[#7A271A]">
                  Organizer {pot.creatorName} can retry fulfillment or refund everyone below.
                </span>
              )}
            </div>
          </section>
        ) : pot.fulfillment && pot.fulfillment.status === "pending" ? (
          <section className="mt-5 rounded-[22px] border border-[#0075EB]/20 bg-[#E8F3FF] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0075EB]">
                <Clock size={18} weight="bold" />
                <span className="font-display text-sm font-bold">
                  Fulfillment Processing with Novac
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#0075EB]">
                Pending
              </span>
            </div>

            <p className="mt-3 break-words text-xs leading-relaxed text-[#1E3A5F]">
              {pot.fulfillment.providerMessage ||
                "Novac has accepted the fulfillment request and is finalizing delivery."}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="break-all font-mono text-[11px] text-[#1E3A5F]">
                REF: {pot.fulfillment.reference}
              </span>
              {isSignedIn && (
                <button
                  type="button"
                  disabled={retryingFulfillment}
                  onClick={handleRetryOrSyncFulfillment}
                  className="rumi-pill-dark min-h-[40px] px-5 py-2 text-xs disabled:opacity-40"
                >
                  <ArrowsClockwise
                    size={14}
                    weight="bold"
                    className={retryingFulfillment ? "animate-spin" : ""}
                  />
                  <span>
                    {retryingFulfillment ? "Checking..." : "Check Status"}
                  </span>
                </button>
              )}
            </div>
          </section>
        ) : pot.fulfillment ? (
          <section className="mt-5 rounded-[22px] border border-[#0B7A43]/20 bg-[#E7F7EE] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6">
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

            {pot.fulfillment.token ? (
              <div className="mt-4 flex flex-col justify-between gap-4 rounded-2xl bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#656B72]">
                    Prepaid Meter Token{" "}
                    {pot.fulfillment.units ? `· ${pot.fulfillment.units}` : ""}
                  </div>
                  <div className="mt-1 break-all font-mono text-lg font-bold tracking-wider text-[#191C1F] sm:break-normal sm:text-2xl">
                    {pot.fulfillment.token}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText("token", pot.fulfillment?.token ?? "")
                  }
                  className="rumi-pill-dark w-full px-5 py-2.5 text-xs sm:w-auto"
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
            ) : !isSignedIn && pot.category === "electricity" ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-xs text-[#384654]">
                <span>
                  Sign in to view and copy the prepaid electricity meter token.
                </span>
                <Link
                  href={signInHref}
                  className="rumi-pill-dark min-h-[36px] px-4 py-1.5 text-xs"
                >
                  <LockKey size={13} weight="bold" />
                  <span>Sign in to view token</span>
                </Link>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B7A43]">
              <span className="min-w-0 break-words">{pot.fulfillment.providerMessage}</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-[11px]">
                  REF: {pot.fulfillment.reference}
                </span>
                <button
                  type="button"
                  onClick={openSettlementReceipt}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#191C1F] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#2C3137]"
                >
                  <DownloadSimple size={13} weight="bold" />
                  <span>Digital Receipt</span>
                </button>
              </div>
            </div>
          </section>
        ) : pot.status === "fulfilling" ? (
          <section className="mt-5 rounded-[22px] border border-[#0075EB]/20 bg-[#E8F3FF] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0075EB]">
                <Clock size={18} weight="bold" />
                <span className="font-display text-sm font-bold">
                  Auto-Fulfillment In Progress
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#0075EB]">
                Fulfilling
              </span>
            </div>

            <p className="mt-3 break-words text-xs leading-relaxed text-[#1E3A5F]">
              All shares have been collected. If settlement did not complete
              automatically, the organizer can trigger a safe retry below.
            </p>

            {isOrganizer && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  disabled={retryingFulfillment}
                  onClick={handleRetryOrSyncFulfillment}
                  className="rumi-pill-dark min-h-[40px] px-5 py-2 text-xs disabled:opacity-40"
                >
                  <ArrowsClockwise
                    size={14}
                    weight="bold"
                    className={retryingFulfillment ? "animate-spin" : ""}
                  />
                  <span>
                    {retryingFulfillment
                      ? "Retrying Fulfillment..."
                      : "Retry Fulfillment"}
                  </span>
                </button>
              </div>
            )}
          </section>
        ) : null}

        {/* Account Required Banner for Signed-Out Contributors */}
        {!isSignedIn && pot.status === "collecting" && (
          <section className="mt-5 rounded-[22px] border border-[#0075EB]/20 bg-[#E8F3FF] p-5 sm:mt-6 sm:rounded-[24px] sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#191C1F] text-white">
                  <LockKey size={18} weight="fill" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-[#191C1F] sm:text-base">
                    Account required to contribute
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#384654]">
                    Sign in or create a free rumi account before paying your
                    share so your receipt, meter token, and instant refund
                    protection are tied to you.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link
                  href={signUpHref}
                  className="rumi-pill-dark min-h-[40px] px-4 py-2 text-xs"
                >
                  Create account
                </Link>
                <Link
                  href={signInHref}
                  className="rumi-pill-outline min-h-[40px] px-4 py-2 text-xs"
                >
                  Log in
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Roommate Contributions Ledger */}
        <section className="rumi-surface mt-5 overflow-hidden sm:mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#191C1F]">
                Roommate Shares
              </h2>
              <p className="mt-0.5 text-xs text-[#656B72]">
                {isSignedIn
                  ? openSlotsCount > 0
                    ? "Claim an open slot or pay your share via Card, Bank Transfer, OPay, PalmPay, or USSD."
                    : "Pay via Card, Bank Transfer, OPay, PalmPay, or USSD."
                  : "Sign in to your rumi account to claim a slot and pay your share."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {canSendReminders && (
                <button
                  type="button"
                  onClick={() => openRemindModal()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#FFF5DF] px-3 py-1 text-xs font-semibold text-[#9A5B00] transition hover:bg-[#FDECC4] active:scale-[0.97]"
                >
                  <BellRinging size={13} weight="fill" />
                  <span>Remind Unpaid ({unpaidContributions.length})</span>
                </button>
              )}
              {openSlotsCount > 0 && pot.status === "collecting" && (
                <span className="rounded-full bg-[#E8F3FF] px-3 py-1 font-mono text-xs font-semibold text-[#0075EB]">
                  {openSlotsCount} open
                </span>
              )}
              <span className="rounded-full bg-[#F5F6F8] px-3 py-1 font-mono text-xs font-semibold text-[#191C1F]">
                {paidCount}/{contributions.length} paid
              </span>
            </div>
          </div>

          <div className="divide-y divide-black/[0.06]">
            {contributions.map((c, idx) => {
              const isOpenSlot = c.isOpenSlot;
              const isCurrentUserRow = c.isCurrentUser;
              const isOrganizerSlot = idx === 0;
              const canPayRow = isOpenSlot || isCurrentUserRow || isOrganizer;
              const canReleaseRow =
                pot.status === "collecting" &&
                c.status !== "paid" &&
                !isOpenSlot &&
                !isOrganizerSlot &&
                (isCurrentUserRow || isOrganizer);

              const subtitleParts: string[] = [];
              if (c.status === "paid") {
                subtitleParts.push(
                  c.novacChannel
                    ? `Paid via ${c.novacChannel}`
                    : "Payment verified",
                );
              } else if (c.status === "refunded") {
                subtitleParts.push(
                  c.refundReference ? `Refund ${c.refundReference}` : "Refunded",
                );
              } else if (isOpenSlot) {
                subtitleParts.push("Waiting for a roommate to claim");
              } else if (isOrganizerSlot) {
                subtitleParts.push("Pot organizer");
              } else if (isCurrentUserRow) {
                subtitleParts.push("Reserved under your account");
              } else {
                subtitleParts.push("Claimed share");
              }

              return (
                <div
                  key={c._id}
                  className={`flex flex-col justify-between gap-3.5 px-5 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-5 ${
                    isCurrentUserRow ? "bg-[#F9FBFF]" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-words font-display text-sm font-bold text-[#191C1F]">
                        {c.roommateName}
                      </span>
                      {isCurrentUserRow && (
                        <span className="rounded-full bg-[#191C1F] px-2 py-0.5 text-[10px] font-semibold text-white">
                          You
                        </span>
                      )}
                      {isOpenSlot && pot.status === "collecting" && (
                        <span className="rounded-full bg-[#E8F3FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0075EB]">
                          Open slot
                        </span>
                      )}
                      {(!isOpenSlot || c.status !== "unpaid") && (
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
                      )}
                    </div>
                    <div className="mt-0.5 break-words text-xs text-[#656B72]">
                      {subtitleParts.join(" · ")}
                      {c.status !== "paid" && c.lastRemindedAt && (
                        <span className="ml-1.5 font-medium text-[#9A5B00]">
                          · Reminded {formatRelativeTime(c.lastRemindedAt)}
                        </span>
                      )}
                    </div>
                    {c.transactionReference && (
                      <div className="mt-0.5 break-all font-mono text-[11px] text-[#656B72]">
                        REF: {c.transactionReference}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:shrink-0 sm:justify-end">
                    <span className="font-display tabular-nums text-base font-bold text-[#191C1F]">
                      {formatNgn(c.expectedAmount)}
                    </span>

                    {c.status === "paid" ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F7EE] px-3.5 py-2 text-xs font-semibold text-[#0B7A43]">
                          <CheckCircle size={15} weight="fill" />
                          <span>Cleared</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openContributionReceipt(c)}
                          className="rumi-pill-outline min-h-[36px] px-3 py-1.5 text-xs"
                        >
                          <Receipt size={13} weight="bold" />
                          <span>Receipt</span>
                        </button>
                      </div>
                    ) : pot.status === "collecting" ? (
                      isSignedIn ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {canSendReminders && !isCurrentUserRow && (
                            <button
                              type="button"
                              onClick={() => openRemindModal(c)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#FFF5DF] px-3 py-1.5 text-xs font-semibold text-[#9A5B00] transition hover:bg-[#FDECC4] active:scale-[0.97]"
                            >
                              <BellRinging size={13} weight="fill" />
                              <span>Remind</span>
                            </button>
                          )}
                          {c.status === "initiated" && c.transactionReference && (
                            <button
                              type="button"
                              disabled={verifyingRef === c.transactionReference}
                              onClick={() =>
                                handleManualVerify(c.transactionReference!)
                              }
                              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs"
                            >
                              <ArrowsClockwise size={13} weight="bold" />
                              <span>
                                {verifyingRef === c.transactionReference
                                  ? "Checking..."
                                  : "Verify"}
                              </span>
                            </button>
                          )}

                          {isOpenSlot && (
                            <button
                              type="button"
                              disabled={claimingId === c._id || payingId === c._id}
                              onClick={() => handleSlotAction(c._id, "claim")}
                              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs"
                            >
                              <UserPlus size={13} weight="bold" />
                              <span>
                                {claimingId === c._id ? "Claiming..." : "Reserve"}
                              </span>
                            </button>
                          )}

                          {canReleaseRow && (
                            <button
                              type="button"
                              disabled={claimingId === c._id}
                              onClick={() => handleSlotAction(c._id, "release")}
                              className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs text-[#656B72]"
                            >
                              <span>
                                {claimingId === c._id ? "Releasing..." : "Release"}
                              </span>
                            </button>
                          )}

                          {canPayRow ? (
                            <button
                              type="button"
                              disabled={payingId === c._id || claimingId === c._id}
                              onClick={() => handlePayShare(c._id)}
                              className="rumi-pill-dark min-h-[40px] px-5 py-2 text-xs"
                            >
                              {payingId === c._id
                                ? "Redirecting..."
                                : isOpenSlot
                                  ? `Claim & Pay ${formatNgn(c.expectedAmount)}`
                                  : `Pay ${formatNgn(c.expectedAmount)}`}
                            </button>
                          ) : (
                            <span className="inline-flex min-h-[38px] items-center rounded-full bg-[#F5F6F8] px-3.5 py-2 text-xs font-semibold text-[#656B72]">
                              Claimed
                            </span>
                          )}
                        </div>
                      ) : (
                        <Link
                          href={signInHref}
                          className="rumi-pill-outline min-h-[40px] px-4 py-2 text-xs"
                        >
                          <LockKey size={13} weight="bold" />
                          <span>
                            {isOpenSlot ? "Sign in to join & pay" : "Sign in to pay"}
                          </span>
                        </Link>
                      )
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Secondary Row: Virtual Account & Refund Controls */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 md:grid-cols-2">
          <div className="rumi-surface min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Direct Bank Transfer
              </h3>
              <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[10px] font-semibold text-[#525860]">
                Dedicated NGN Account
              </span>
            </div>

            {!isSignedIn ? (
              <div className="mt-3">
                <p className="text-xs leading-relaxed text-[#656B72]">
                  Sign in or create a free rumi account to view or generate this
                  pot&apos;s dedicated NGN bank transfer account.
                </p>
                <Link
                  href={signInHref}
                  className="rumi-pill-outline mt-4 w-full px-5 py-2.5 text-xs sm:w-auto"
                >
                  <LockKey size={13} weight="bold" />
                  <span>Sign in to view account</span>
                </Link>
              </div>
            ) : pot.virtualAccount ? (
              <div className="mt-4 rounded-2xl bg-[#F5F6F8] p-4">
                <div className="break-words text-xs text-[#656B72]">
                  {pot.virtualAccount.bankName}
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="break-all font-mono text-lg font-bold text-[#191C1F] sm:text-xl">
                    {pot.virtualAccount.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText("va", pot.virtualAccount?.accountNumber ?? "")
                    }
                    className="rumi-pill-outline min-h-[36px] shrink-0 px-3 py-1.5 text-xs"
                  >
                    {copiedLabel === "va" ? (
                      <Check size={13} weight="bold" className="text-[#0B7A43]" />
                    ) : (
                      <Copy size={13} weight="bold" />
                    )}
                    <span>{copiedLabel === "va" ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className="mt-1 break-words text-xs text-[#656B72]">
                  {pot.virtualAccount.accountName}
                </div>
                <div className="mt-2.5 border-t border-black/[0.06] pt-2 text-[11px] text-[#525860]">
                  {pot.status === "collecting"
                    ? "Transfers sent to this account are automatically verified and credited to the pot."
                    : "Closed — transfers are no longer accepted for this pot."}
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
                  disabled={creatingVa || pot.status !== "collecting" || isArchived}
                  onClick={handleCreateVirtualAccount}
                  className="rumi-pill-outline mt-4 w-full whitespace-normal px-5 py-2.5 text-center text-xs disabled:opacity-40 sm:w-auto"
                >
                  {creatingVa
                    ? "Provisioning Account..."
                    : "Provision Dedicated NGN Account"}
                </button>
              </div>
            )}
          </div>

          <div className="rumi-surface min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Pot Safety &amp; Controls
              </h3>
              <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[10px] font-semibold text-[#525860]">
                {isArchived ? "Archived" : "Protected"}
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#656B72]">
              {canHardDelete
                ? "No shares have been paid yet. You can delete this pot permanently or archive it to clear your active list."
                : canCancelAndRefund
                  ? pot.status === "refunding"
                    ? "Some contributor refunds are still pending. Resume refunds below to finish returning remaining paid shares."
                    : "If roommates cancel before the pot hits 100%, the organizer can refund everyone who already paid in one tap."
                  : pot.status === "collecting" && pot.virtualAccount
                    ? "This pot has a dedicated bank transfer account attached. Archive it instead of deleting so any late transfers can still be matched."
                    : pot.status === "fulfilling" || pot.status === "refunding"
                      ? "Settlement or refund processing is currently in progress. Controls will unlock once Novac confirms the status."
                      : "Settled and refunded pots keep receipts and prepaid tokens permanently. Archive this pot to tidy up your active lists."}
            </p>

            {!isSignedIn ? (
              <Link
                href={signInHref}
                className="rumi-pill-outline mt-4 w-full px-5 py-2.5 text-xs sm:w-auto"
              >
                <LockKey size={13} weight="bold" />
                <span>Sign in as organizer</span>
              </Link>
            ) : !isOrganizer ? (
              <p className="mt-3 break-words rounded-xl bg-[#F5F6F8] px-3.5 py-2.5 text-[11px] text-[#656B72]">
                Only pot organizer{" "}
                <span className="font-semibold text-[#191C1F]">
                  {pot.creatorName}
                </span>{" "}
                can cancel, archive, or delete this pot.
              </p>
            ) : canCancelAndRefund ? (
              confirmRefund ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={refunding}
                    onClick={() => {
                      setConfirmRefund(false);
                      void handleCancelAndRefund();
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#B42318] px-5 py-2.5 text-center font-display text-xs font-semibold text-white transition-[opacity,transform] duration-150 active:scale-[0.97] disabled:opacity-40 sm:flex-none"
                  >
                    {refunding
                      ? "Processing Refunds..."
                      : pot.status === "refunding"
                        ? "Confirm Resume Refunds"
                        : "Confirm Refund All"}
                  </button>
                  <button
                    type="button"
                    disabled={refunding}
                    onClick={() => setConfirmRefund(false)}
                    className="rumi-pill-outline min-h-[44px] px-4 py-2.5 text-xs"
                  >
                    Keep Pot
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={refunding}
                  onClick={() => setConfirmRefund(true)}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#FDECEC] px-5 py-2.5 text-center font-display text-xs font-semibold text-[#B42318] transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 sm:w-auto [@media(hover:hover)]:hover:bg-[#FAD4D4]"
                >
                  {refunding
                    ? "Processing Refunds..."
                    : pot.status === "refunding"
                      ? "Resume Refunds"
                      : "Cancel Pot & Refund Everyone"}
                </button>
              )
            ) : canHardDelete ? (
              confirmDelete ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDeletePot()}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#B42318] px-5 py-2.5 text-center font-display text-xs font-semibold text-white transition-[opacity,transform] duration-150 active:scale-[0.97] disabled:opacity-40 sm:flex-none"
                  >
                    <Trash size={14} weight="bold" />
                    <span>{deleting ? "Deleting..." : "Confirm Delete"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="rumi-pill-outline min-h-[44px] px-4 py-2.5 text-xs"
                  >
                    Keep Pot
                  </button>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting || archiving}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FDECEC] px-5 py-2.5 text-center font-display text-xs font-semibold text-[#B42318] transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 sm:flex-none [@media(hover:hover)]:hover:bg-[#FAD4D4]"
                  >
                    <Trash size={14} weight="bold" />
                    <span>Delete Pot</span>
                  </button>
                  <button
                    type="button"
                    disabled={archiving || deleting}
                    onClick={() => void handleToggleArchive(!isArchived)}
                    className="rumi-pill-outline min-h-[44px] flex-1 px-4 py-2.5 text-xs sm:flex-none"
                  >
                    <Archive size={14} weight="bold" />
                    <span>
                      {archiving
                        ? "Saving..."
                        : isArchived
                          ? "Restore"
                          : "Archive"}
                    </span>
                  </button>
                </div>
              )
            ) : canArchive || isArchived ? (
              <button
                type="button"
                disabled={archiving}
                onClick={() => void handleToggleArchive(!isArchived)}
                className="rumi-pill-outline mt-4 min-h-[44px] w-full px-5 py-2.5 text-xs sm:w-auto"
              >
                <Archive size={14} weight="bold" />
                <span>
                  {archiving
                    ? isArchived
                      ? "Restoring..."
                      : "Archiving..."
                    : isArchived
                      ? "Restore from Archive"
                      : "Archive Pot"}
                </span>
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-[#F5F6F8] px-3.5 py-2.5 text-[11px] text-[#656B72]">
                {hasInitiatedPayment
                  ? "A roommate has an active checkout in progress. Verify or wait for it to finish before deleting."
                  : "Controls are temporarily locked while this pot finishes processing."}
              </p>
            )}
          </div>
        </div>

        {/* Pot Activity History */}
        {potLogs && potLogs.length > 0 && (
          <section className="rumi-surface mt-5 min-w-0 p-5 sm:mt-6 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#191C1F]">
                Pot Activity
              </h3>
              <span className="shrink-0 text-xs text-[#656B72]">
                {potLogs.length} updates
              </span>
            </div>
            <div className="space-y-2">
              {potLogs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F6F8] px-4 py-3 text-xs"
                >
                  <span className="min-w-0 break-words text-[#191C1F] [overflow-wrap:anywhere]">
                    {log.summary}
                  </span>
                  <span className="shrink-0 text-[11px] text-[#656B72]">
                    {formatRelativeTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <PotQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        shareUrl={shareUrl}
        potTitle={pot.title}
        potSlug={pot.slug}
        targetAmount={pot.targetAmount}
        whatsappHref={`https://wa.me/?text=${whatsappText}`}
      />

      <ReminderModal
        open={reminderState.open}
        onClose={() =>
          setReminderState((prev) => ({ ...prev, open: false }))
        }
        potSlug={pot.slug}
        potTitle={pot.title}
        collectedAmount={pot.collectedAmount}
        targetAmount={pot.targetAmount}
        shareUrl={shareUrl}
        targets={reminderState.targets}
        remindAll={reminderState.remindAll}
        onSuccess={(summary) => setActionSuccess(summary)}
      />

      {pendingCheckout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="novac-test-checkout-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E5E9] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                  Novac Test Checkout
                </span>
                <h3
                  id="novac-test-checkout-title"
                  className="mt-2 text-lg font-bold text-[#191C1F]"
                >
                  Select payment method
                </h3>
                <p className="mt-0.5 text-xs text-[#656B72]">
                  Paying NGN {pendingCheckout.amount.toLocaleString()} for{" "}
                  {pendingCheckout.roommateName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                className="rounded-lg p-1.5 text-[#656B72] hover:bg-[#F5F6F8] hover:text-[#191C1F]"
                aria-label="Close checkout"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {(
                [
                  {
                    id: "PWBT",
                    title: "Pay with Bank Transfer",
                    subtitle: "Instant virtual account transfer (Test)",
                  },
                  {
                    id: "CARD",
                    title: "Debit / Credit Card",
                    subtitle: "Visa, Mastercard, Verve (Test)",
                  },
                  {
                    id: "USSD",
                    title: "USSD Transfer",
                    subtitle: "Dial bank USSD code (Test)",
                  },
                  {
                    id: "OPAY",
                    title: "OPay Wallet",
                    subtitle: "Pay with OPay (Test)",
                  },
                  {
                    id: "PALMPAY",
                    title: "PalmPay Wallet",
                    subtitle: "Pay with PalmPay (Test)",
                  },
                ] as const
              ).map((method) => {
                const selected = selectedPaymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedPaymentMethod(method.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                      selected
                        ? "border-[#191C1F] bg-[#F5F6F8] ring-1 ring-[#191C1F]"
                        : "border-[#E2E5E9] bg-white hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#191C1F]">
                        {method.title}
                      </div>
                      <div className="text-xs text-[#656B72]">
                        {method.subtitle}
                      </div>
                    </div>
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        selected
                          ? "border-[#191C1F] bg-[#191C1F]"
                          : "border-[#C4C9D0]"
                      }`}
                    >
                      {selected && (
                        <div className="h-1.5 w-1.5 rounded-full bg-white" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {(selectedPaymentMethod === "PWBT" ||
              selectedPaymentMethod === "USSD") && (
              <div className="mt-4 space-y-3 rounded-xl border border-[#E2E5E9] bg-[#F9FAFB] p-3.5">
                <div>
                  <label
                    htmlFor="novac-test-bank"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Select Bank
                  </label>
                  <select
                    id="novac-test-bank"
                    value={selectedBank}
                    onChange={(e) => setSelectedBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E5E9] bg-white px-3 py-2 text-sm text-[#191C1F] focus:border-[#191C1F] focus:outline-none"
                  >
                    <option value="GTBank">GTBank</option>
                    <option value="Access Bank">Access Bank</option>
                    <option value="Zenith Bank">Zenith Bank</option>
                    <option value="First Bank">First Bank</option>
                    <option value="UBA">UBA</option>
                    <option value="Kuda Microfinance Bank">Kuda</option>
                    <option value="OPay">OPay</option>
                    <option value="PalmPay">PalmPay</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="novac-test-account"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Account Number
                  </label>
                  <input
                    id="novac-test-account"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="0123456789"
                    value={accountNumber}
                    onChange={(e) =>
                      setAccountNumber(e.target.value.replace(/\D/g, ""))
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E5E9] bg-white px-3 py-2 font-mono text-sm text-[#191C1F] placeholder:text-[#9AA0A6] focus:border-[#191C1F] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {pendingCheckout.transactionReference && (
              <p className="mt-3 text-[11px] text-[#656B72]">
                Ref: <span className="font-mono">{pendingCheckout.transactionReference}</span>
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                className="rounded-xl border border-[#E2E5E9] px-4 py-2.5 text-sm font-semibold text-[#191C1F] hover:bg-[#F5F6F8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTestCheckout}
                className="rounded-xl bg-[#191C1F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2B3036]"
              >
                Make Payment (NGN {pendingCheckout.amount.toLocaleString()})
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
