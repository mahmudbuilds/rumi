import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";
import { executePotFulfillment } from "@/lib/fulfillment";
import { isAllowedNovacWebhookIp, novac } from "@/lib/novac";

interface NovacWebhookBody {
  notify?: string;
  notifyType?: string;
  data?: {
    transactionReference?: string;
    reference?: string;
    amount?: number;
    currency?: string;
    channel?: string;
    domain?: string;
    status?: string;
  };
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    "";

  if (!isAllowedNovacWebhookIp(clientIp)) {
    return NextResponse.json(
      { error: "Unauthorized webhook source IP" },
      { status: 403 },
    );
  }

  let payload: NovacWebhookBody;
  try {
    payload = (await request.json()) as NovacWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const notify = payload.notify ?? "unknown";
  const notifyType = payload.notifyType ?? "unknown";
  const txRef =
    payload.data?.transactionReference || payload.data?.reference || "";

  await fetchMutation(api.audit.logEvent, {
    eventType: "webhook_received",
    endpoint: "POST /api/webhooks/novac",
    reference: txRef || undefined,
    status: "success",
    summary: `Webhook received: notify=${notify}, notifyType=${notifyType} from IP ${clientIp || "verified"}`,
    payloadPreview: JSON.stringify(payload).slice(0, 400),
  });

  if (
    (notify === "transaction" ||
      notify === "wallet_funding" ||
      notify === "banktransfer") &&
    notifyType === "successful" &&
    txRef
  ) {
    try {
      // Never trust webhook body alone — always verify server-side with Novac Secret Key
      const verification = await novac.verifyCheckoutTransaction(txRef);
      const data = verification.data;

      if (
        verification.status &&
        data?.status === "successful" &&
        data.currency === "NGN"
      ) {
        const existing = await fetchQuery(api.pots.getContributionByReference, {
          transactionReference: txRef,
        });

        if (existing) {
          const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
            transactionReference: txRef,
            amount: Number(data.amount),
            channel: data.channel,
            domain: data.domain,
          });

          await fetchMutation(api.audit.logEvent, {
            potId: recorded.potId,
            potSlug: recorded.potSlug,
            eventType: "checkout_verified",
            endpoint: `GET /api/v1/checkout/${txRef}/verify`,
            reference: txRef,
            status: "success",
            summary: recorded.alreadyProcessed
              ? `Idempotent webhook replay ignored for ${txRef}`
              : `Webhook verified NGN ${Number(data.amount).toLocaleString()} for pot ${recorded.potSlug}`,
          });

          if (recorded.shouldFulfill) {
            await executePotFulfillment(recorded.potSlug);
          }
        }
      }
    } catch (err) {
      await fetchMutation(api.audit.logEvent, {
        eventType: "error",
        endpoint: `GET /api/v1/checkout/${txRef}/verify`,
        reference: txRef,
        status: "error",
        summary: `Webhook verification error: ${err instanceof Error ? err.message : "unknown"}`,
      });
    }
  }

  // Always return 200 OK quickly so Novac does not retry unnecessarily
  return NextResponse.json({ received: true }, { status: 200 });
}
