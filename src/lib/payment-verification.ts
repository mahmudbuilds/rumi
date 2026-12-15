import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import { createConvexServerToken } from "./convex-server";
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
 * Resolves the trusted public app origin for payment redirect callbacks.
 * Always prefers configured `NEXT_PUBLIC_APP_URL` and never trusts spoofable
 * `X-Forwarded-Host` or `Origin` request headers.
 */
export function resolveAppOrigin(req: Pick<NextRequest, "nextUrl">): string {
  const configuredOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (configuredOrigin) {
    return configuredOrigin;
  }

  const requestOrigin = normalizeOrigin(req.nextUrl.origin);
  if (requestOrigin && !requestOrigin.includes("0.0.0.0")) {
    return requestOrigin;
  }

  return "http://localhost:3000";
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
      outcome: "late_payment";
      potSlug: string;
      status: string;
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
 * Server-side, idempotent verification of a Novac Test API checkout contribution.
 * Never trusts client query status — always calls Novac's Verify API with
 * NOVAC_SECRET_KEY, strictly validates reference/currency/amount/test-domain,
 * records payment once, and triggers automatic pot fulfillment at 100%.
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
    serverToken: createConvexServerToken(),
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
  const remoteRef = data?.transactionReference?.trim() ?? "";
  const remoteCurrency = data?.currency?.trim().toUpperCase() ?? "";
  const remoteDomain = data?.domain?.trim().toLowerCase() ?? "test";
  const verifiedAmount = Number(data?.amount);

  const isValid =
    verification.status === true &&
    isNovacSuccessfulStatus(remoteStatus) &&
    remoteRef === reference &&
    remoteCurrency === "NGN" &&
    remoteDomain === "test" &&
    Number.isFinite(verifiedAmount) &&
    verifiedAmount >= contribution.expectedAmount;

  if (isValid) {
    const channel = data.channel || "card";
    const domain = "test";

    const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
      serverToken: createConvexServerToken(),
      transactionReference: reference,
      amount: verifiedAmount,
      channel,
      domain,
    });

    if (recorded.latePayment) {
      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "late_payment",
        endpoint: `GET /api/v1/checkout/${reference}/verify`,
        reference,
        status: "error",
        summary: `Late payment NGN ${verifiedAmount.toLocaleString()} arrived after pot status became "${recorded.potStatus}" — not credited to pot`,
        payloadPreview: JSON.stringify({
          status: data.status,
          amount: data.amount,
          potStatus: recorded.potStatus,
          source: opts.source,
        }),
      });
      return {
        outcome: "late_payment",
        potSlug: pot.slug,
        status: recorded.potStatus,
      };
    }

    if (!recorded.alreadyProcessed) {
      const sourceLabel =
        opts.source === "callback"
          ? "Server-verified"
          : opts.source === "auto"
            ? "Auto-verified"
            : "Manual re-verify confirmed";

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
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
      try {
        await executePotFulfillment(recorded.potSlug);
      } catch (fulfillErr) {
        const errMsg =
          fulfillErr instanceof Error
            ? fulfillErr.message
            : "Unexpected fulfillment error";
        await fetchMutation(api.pots.recordFulfillment, {
          serverToken: createConvexServerToken(),
          potId: pot._id,
          fulfillment: {
            reference: `ERR-${reference.slice(-12)}`,
            status: "failed",
            providerMessage: errMsg,
            completedAt: Date.now(),
            mode: "sandbox_simulated",
          },
        });
      }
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
      serverToken: createConvexServerToken(),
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
          : result.outcome === "late_payment"
            ? "late"
            : "failed";

    return NextResponse.redirect(
      `${appOrigin}/pot/${result.potSlug}?payment=${paymentState}&ref=${encodeURIComponent(reference)}&from_checkout=1`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "verification_error";
    try {
      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        eventType: "error",
        endpoint: `GET /api/v1/checkout/${reference}/verify`,
        reference,
        status: "error",
        summary: `Callback verification error: ${msg}`,
      });
    } catch {
      // Non-blocking audit log on failure
    }

    return NextResponse.redirect(`${appOrigin}/?payment=error`);
  }
}
