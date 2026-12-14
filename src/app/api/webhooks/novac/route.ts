import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { isAllowedNovacWebhookIp, novac } from "@/lib/novac";
import { executePotFulfillment } from "@/lib/fulfillment";

interface NovacWebhookPayload {
  notify?: string;
  notifyType?: string;
  data?: {
    transactionReference?: string;
    reference?: string;
    amount?: number | string;
    currency?: string;
    status?: string;
    channel?: string;
    domain?: string;
  };
}

/**
 * Novac Official Webhook Endpoint.
 * 1. Validates source IP against 18.233.137.110 (configurable via NOVAC_WEBHOOK_ALLOWED_IPS).
 * 2. Never trusts raw webhook body alone — verifies via GET /api/v1/checkout/{ref}/verify.
 * 3. Records idempotently in Convex and auto-fulfills the pot at 100%.
 * 4. Always returns HTTP 200 OK quickly to prevent Novac retry storms.
 */
export async function POST(req: NextRequest) {
  const rawIp =
    req.headers.get("x-forwarded-for") ||
    req.headers.get("x-real-ip") ||
    "";

  if (!isAllowedNovacWebhookIp(rawIp)) {
    return NextResponse.json(
      { received: false, error: "Forbidden webhook source IP" },
      { status: 403 },
    );
  }

  let payload: NovacWebhookPayload;
  try {
    payload = (await req.json()) as NovacWebhookPayload;
  } catch {
    return NextResponse.json({ received: true, ignored: "invalid_json" });
  }

  const notify = payload.notify ?? "unknown";
  const notifyType = payload.notifyType ?? "unknown";
  const reference =
    payload.data?.transactionReference || payload.data?.reference || "";

  await fetchMutation(api.audit.logEvent, {
    eventType: "webhook_received",
    endpoint: "POST /api/webhooks/novac",
    reference: reference || undefined,
    status: notifyType === "successful" ? "success" : "pending",
    summary: `Received Novac webhook notify=${notify} type=${notifyType} from IP ${rawIp || "local"}`,
    payloadPreview: JSON.stringify(payload).slice(0, 400),
  });

  if (
    reference &&
    ["transaction", "wallet_funding", "banktransfer"].includes(notify) &&
    notifyType === "successful"
  ) {
    try {
      const existing = await fetchQuery(api.pots.getContributionByReference, {
        transactionReference: reference,
      });

      if (existing) {
        const verification = await novac.verifyCheckoutTransaction(reference);
        const data = verification.data;

        const isValid =
          verification.status === true &&
          data?.status === "successful" &&
          data.transactionReference === reference &&
          data.currency?.toUpperCase() === "NGN" &&
          Number(data.amount) >= existing.contribution.expectedAmount;

        if (isValid) {
          const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
            transactionReference: reference,
            amount: Number(data.amount),
            channel: data.channel || payload.data?.channel || "banktransfer",
            domain: data.domain || "test",
          });

          await fetchMutation(api.audit.logEvent, {
            potId: recorded.potId,
            potSlug: recorded.potSlug,
            eventType: "checkout_verified",
            endpoint: `GET /api/v1/checkout/${reference}/verify`,
            reference,
            status: "success",
            summary: recorded.alreadyProcessed
              ? `Duplicate webhook safely skipped (idempotent) for ${reference}`
              : `Webhook server-verified NGN ${Number(data.amount).toLocaleString()} and updated pot`,
          });

          if (recorded.shouldFulfill) {
            await executePotFulfillment(recorded.potSlug);
          }
        }
      }
    } catch (err) {
      await fetchMutation(api.audit.logEvent, {
        eventType: "error",
        endpoint: "POST /api/webhooks/novac",
        reference,
        status: "error",
        summary: `Webhook server-verify error: ${err instanceof Error ? err.message : "unknown"}`,
      });
    }
  }

  return NextResponse.json({ received: true });
}
