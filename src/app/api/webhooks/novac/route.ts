import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import {
  isAllowedNovacWebhookIp,
  isNovacSuccessfulStatus,
  novac,
} from "@/lib/novac";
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
    accountNumber?: string;
    account_number?: string;
    virtualAccountReference?: string;
    customer?: {
      name?: string;
      email?: string;
    };
    transferDetail?: {
      bankCode?: string;
      bankName?: string;
      accountNumber?: string;
      sessionId?: string;
      creditAccountName?: string;
      originatorName?: string;
      originatorAccountNumber?: string;
    };
  };
}

/**
 * Novac Official Webhook Endpoint.
 * 1. Validates source IP against 18.233.137.110 (configurable via NOVAC_WEBHOOK_ALLOWED_IPS).
 * 2. Never trusts raw webhook body alone — verifies via Novac Verify / Transfers API.
 * 3. Handles:
 *    - Hosted Checkout share contributions (idempotent)
 *    - Dedicated Pot Virtual Account incoming bank transfers (idempotent)
 *    - Payout transfer final status webhooks (notify: "payout")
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

  const notify = (payload.notify ?? "unknown").toLowerCase();
  const notifyType = (payload.notifyType ?? "unknown").toLowerCase();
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

  // 1. Payout status webhooks (notify: "payout")
  if (notify === "payout" && reference) {
    try {
      const pot = await fetchQuery(api.pots.getByFulfillmentReference, {
        reference,
      });

      if (pot && pot.fulfillment) {
        const transferCheck = await novac.getTransferStatus(reference);
        const remoteStatus = String(
          transferCheck.data?.status ?? notifyType,
        ).toLowerCase();

        const nextStatus =
          remoteStatus === "successful"
            ? ("successful" as const)
            : remoteStatus === "failed" || remoteStatus === "reversed"
              ? ("failed" as const)
              : ("pending" as const);

        await fetchMutation(api.pots.recordFulfillment, {
          potId: pot._id,
          fulfillment: {
            ...pot.fulfillment,
            status: nextStatus,
            providerMessage:
              nextStatus === "successful"
                ? `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${pot.payoutDetails?.accountName ?? "recipient"} (${pot.payoutDetails?.bankName ?? "Bank"})`
                : nextStatus === "failed"
                  ? transferCheck.data?.providerResponseMessage ||
                    transferCheck.message ||
                    `Transfer ${remoteStatus} at Novac`
                  : pot.fulfillment.providerMessage,
            completedAt: Date.now(),
          },
        });

        await fetchMutation(api.audit.logEvent, {
          potId: pot._id,
          potSlug: pot.slug,
          eventType: "payout_webhook",
          endpoint: `GET /api/v1/transfers/${reference}`,
          reference,
          status:
            nextStatus === "successful"
              ? "success"
              : nextStatus === "failed"
                ? "error"
                : "pending",
          summary: `Verified payout webhook status="${remoteStatus}" for ${pot.title}`,
          payloadPreview: JSON.stringify(transferCheck).slice(0, 400),
        });
      }
    } catch (err) {
      await fetchMutation(api.audit.logEvent, {
        eventType: "error",
        endpoint: "POST /api/webhooks/novac",
        reference,
        status: "error",
        summary: `Payout webhook verify error: ${err instanceof Error ? err.message : "unknown"}`,
      });
    }

    return NextResponse.json({ received: true });
  }

  // 2. Collection webhooks (Checkout shares + Dedicated Virtual Account deposits)
  if (
    reference &&
    ["transaction", "wallet_funding", "banktransfer"].includes(notify) &&
    isNovacSuccessfulStatus(notifyType)
  ) {
    try {
      const existing = await fetchQuery(api.pots.getContributionByReference, {
        transactionReference: reference,
      });

      if (existing) {
        // 2a. Hosted checkout contribution
        const verification = await novac.verifyPaymentReference(reference);
        const data = verification.data;

        const isValid =
          verification.status === true &&
          isNovacSuccessfulStatus(data?.status) &&
          (!data?.transactionReference ||
            data.transactionReference.trim() === reference) &&
          (data?.currency?.toUpperCase() ?? "NGN") === "NGN" &&
          Number(data?.amount) >= existing.contribution.expectedAmount;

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
      } else {
        // 2b. Dedicated Pot Virtual Account incoming bank transfer
        const verification = await novac.verifyPaymentReference(reference);
        const data = verification.data;

        const verifiedAmount = Number(data?.amount ?? 0);
        const isVerifiedSuccess =
          verification.status === true &&
          isNovacSuccessfulStatus(data?.status) &&
          (data?.currency?.toUpperCase() ?? "NGN") === "NGN" &&
          Number.isFinite(verifiedAmount) &&
          verifiedAmount > 0;

        if (isVerifiedSuccess) {
          const candidateAccountNumber =
            data.transferDetail?.accountNumber ||
            payload.data?.transferDetail?.accountNumber ||
            payload.data?.accountNumber ||
            payload.data?.account_number ||
            undefined;

          const candidateVaRef =
            payload.data?.virtualAccountReference ||
            payload.data?.reference ||
            undefined;

          const matchedPot = await fetchQuery(api.pots.getByVirtualAccount, {
            ...(candidateAccountNumber
              ? { accountNumber: candidateAccountNumber }
              : {}),
            ...(candidateVaRef ? { reference: candidateVaRef } : {}),
          });

          if (matchedPot) {
            const originatorName =
              data.transferDetail?.originatorName ||
              payload.data?.transferDetail?.originatorName ||
              data.customer?.name ||
              payload.data?.customer?.name ||
              undefined;

            const recorded = await fetchMutation(
              api.pots.recordVirtualAccountDeposit,
              {
                potId: matchedPot._id,
                transactionReference: data.transactionReference || reference,
                amount: verifiedAmount,
                originatorName,
                channel: data.channel || payload.data?.channel || "banktransfer",
                domain: data.domain || payload.data?.domain || "test",
              },
            );

            await fetchMutation(api.audit.logEvent, {
              potId: recorded.potId,
              potSlug: recorded.potSlug,
              eventType: "virtual_account_deposit",
              endpoint: "POST /api/webhooks/novac (virtual-account)",
              reference: data.transactionReference || reference,
              status: "success",
              summary: recorded.alreadyProcessed
                ? `Duplicate virtual account deposit skipped (idempotent) for ${reference}`
                : `Credited NGN ${verifiedAmount.toLocaleString()} bank transfer${originatorName ? ` from ${originatorName}` : ""} to pot virtual account`,
              payloadPreview: JSON.stringify({
                accountNumber: candidateAccountNumber,
                originatorName,
                amount: verifiedAmount,
                collectedAmount: recorded.collectedAmount,
                targetAmount: recorded.targetAmount,
              }),
            });

            if (recorded.shouldFulfill) {
              await executePotFulfillment(recorded.potSlug);
            }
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
