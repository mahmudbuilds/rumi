import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import {
  isNovacPendingStatus,
  isNovacSuccessfulStatus,
  novac,
  type VerifyTransactionResponse,
} from "./novac";
import { executePotFulfillment } from "./fulfillment";

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the active public app origin for payment redirect callbacks.
 * Prefers the incoming request's forwarded host/origin so production, preview,
 * and localhost sessions always redirect back to the exact origin the user came from,
 * falling back to NEXT_PUBLIC_APP_URL when needed.
 */
export function resolveAppOrigin(req: NextRequest): string {
  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";

  if (forwardedHost) {
    const forwardedOrigin = normalizeOrigin(
      `${forwardedProto}://${forwardedHost}`,
    );
    if (forwardedOrigin) {
      return forwardedOrigin;
    }
  }

  const headerOrigin = normalizeOrigin(req.headers.get("origin"));
  if (headerOrigin) {
    return headerOrigin;
  }

  const requestOrigin = normalizeOrigin(req.nextUrl.origin);
  if (requestOrigin && !requestOrigin.includes("0.0.0.0")) {
    return requestOrigin;
  }

  return (
    normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL) || "http://localhost:3000"
  );
}

/**
 * Extracts a Novac transaction reference from either a dynamic path segment
 * or any query parameter alias Novac checkout/3DS callbacks may append.
 */
export function extractCallbackReference(
  searchParams: URLSearchParams,
  pathReference?: string,
): string {
  const candidates = [
    pathReference,
    searchParams.get("reference"),
    searchParams.get("transactionReference"),
    searchParams.get("transactionRef"),
    searchParams.get("trxref"),
    searchParams.get("tx_ref"),
    searchParams.get("ref"),
  ];

  for (const candidate of candidates) {
    const cleaned = candidate?.trim();
    if (cleaned) {
      return cleaned;
    }
  }
  return "";
}

export type VerifySource = "callback" | "auto" | "manual";

export type VerifyContributionResult =
  | {
      outcome: "not_found";
    }
  | {
      outcome: "verified";
      alreadyProcessed: boolean;
      potSlug: string;
      status: "successful";
      amount: number;
      channel: string;
    }
  | {
      outcome: "pending" | "failed";
      potSlug: string;
      status: string;
    };

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Server-side, idempotent verification of a Novac checkout contribution.
 * Never trusts client query status — always calls Novac's Verify API with
 * NOVAC_SECRET_KEY, validates amount/currency/reference, records payment once,
 * and triggers automatic pot fulfillment when 100% funded.
 */
export async function verifyAndRecordContributionPayment(opts: {
  reference: string;
  expectedPotSlug?: string;
  source: VerifySource;
  /** Optional short backoff delays (ms) when Novac returns pending during callback race. */
  retryDelaysMs?: number[];
}): Promise<VerifyContributionResult> {
  const reference = opts.reference.trim();
  const existing = await fetchQuery(api.pots.getContributionByReference, {
    transactionReference: reference,
  });

  if (
    !existing ||
    (opts.expectedPotSlug && existing.pot.slug !== opts.expectedPotSlug)
  ) {
    return { outcome: "not_found" };
  }

  const { contribution, pot } = existing;

  // Already cleared (e.g. by webhook, callback, or another tab) — return cleanly
  if (contribution.status === "paid") {
    return {
      outcome: "verified",
      alreadyProcessed: true,
      potSlug: pot.slug,
      status: "successful",
      amount: contribution.paidAmount || contribution.expectedAmount,
      channel: contribution.novacChannel || "card",
    };
  }

  const retryDelays = opts.retryDelaysMs ?? [];
  let verification: VerifyTransactionResponse =
    await novac.verifyPaymentReference(reference);

  for (const delayMs of retryDelays) {
    const status = verification.data?.status;
    if (verification.status === true && isNovacSuccessfulStatus(status)) {
      break;
    }
    if (!isNovacPendingStatus(status)) {
      break;
    }
    await sleep(delayMs);
    verification = await novac.verifyPaymentReference(reference);
  }

  const data = verification.data;
  const remoteStatus = String(data?.status ?? "pending").trim();
  const matchesReference =
    !data?.transactionReference ||
    data.transactionReference.trim() === reference;

  const isValid =
    verification.status === true &&
    isNovacSuccessfulStatus(remoteStatus) &&
    matchesReference &&
    (data?.currency?.toUpperCase() ?? "NGN") === "NGN" &&
    Number(data?.amount) >= contribution.expectedAmount;

  if (isValid) {
    const verifiedAmount = Number(data.amount);
    const channel = data.channel || "card";
    const domain = data.domain || "test";

    const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
      transactionReference: reference,
      amount: verifiedAmount,
      channel,
      domain,
    });

    if (!recorded.alreadyProcessed) {
      const sourceLabel =
        opts.source === "callback"
          ? "Server-verified"
          : opts.source === "auto"
            ? "Auto-verified"
            : "Manual re-verify confirmed";

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "checkout_verified",
        endpoint: `GET /api/v1/checkout/${reference}/verify`,
        reference,
        status: "success",
        summary: `${sourceLabel} NGN ${verifiedAmount.toLocaleString()} from ${contribution.roommateName} (${channel} / ${domain})`,
        payloadPreview: JSON.stringify({
          status: data.status,
          amount: data.amount,
          currency: data.currency,
          channel,
          domain,
          source: opts.source,
        }),
      });
    }

    if (recorded.shouldFulfill) {
      await executePotFulfillment(recorded.potSlug);
    }

    return {
      outcome: "verified",
      alreadyProcessed: recorded.alreadyProcessed,
      potSlug: pot.slug,
      status: "successful",
      amount: verifiedAmount,
      channel,
    };
  }

  const isPending = isNovacPendingStatus(remoteStatus);

  // Avoid spamming audit logs on silent background auto-polls while the user is still paying
  if (opts.source !== "auto") {
    const prefix =
      opts.source === "callback" ? "Verification" : "Manual re-verify";
    await fetchMutation(api.audit.logEvent, {
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "checkout_verified",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: isPending ? "pending" : "error",
      summary: `${prefix} returned status="${remoteStatus || "unknown"}" for ${contribution.roommateName}`,
      payloadPreview: JSON.stringify({
        status: data?.status,
        amount: data?.amount,
        currency: data?.currency,
        channel: data?.channel,
        domain: data?.domain,
        source: opts.source,
      }),
    });
  }

  return {
    outcome: isPending ? "pending" : "failed",
    potSlug: pot.slug,
    status: remoteStatus || "pending",
  };
}

/**
 * Shared Novac Redirect Callback handler for both `/api/payment/callback`
 * and `/api/payment/callback/[reference]`.
 */
export async function handlePaymentCallback(
  req: NextRequest,
  pathReference?: string,
): Promise<NextResponse> {
  const reference = extractCallbackReference(
    req.nextUrl.searchParams,
    pathReference,
  );
  const appOrigin = resolveAppOrigin(req);

  if (!reference) {
    return NextResponse.redirect(`${appOrigin}/?payment=missing_reference`);
  }

  try {
    const result = await verifyAndRecordContributionPayment({
      reference,
      source: "callback",
      // Handle brief settlement lag right after Novac redirects the browser back
      retryDelaysMs: [900, 1600],
    });

    if (result.outcome === "not_found") {
      return NextResponse.redirect(
        `${appOrigin}/?payment=unknown_reference&ref=${encodeURIComponent(reference)}`,
      );
    }

    const paymentState =
      result.outcome === "verified"
        ? "verified"
        : result.outcome === "pending"
          ? "pending"
          : "failed";

    return NextResponse.redirect(
      `${appOrigin}/pot/${result.potSlug}?payment=${paymentState}&ref=${encodeURIComponent(reference)}&from_checkout=1`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "verification_error";
    await fetchMutation(api.audit.logEvent, {
      eventType: "error",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: "error",
      summary: `Callback verification error: ${msg}`,
    });

    return NextResponse.redirect(
      `${appOrigin}/?payment=error&message=${encodeURIComponent(msg)}`,
    );
  }
}
