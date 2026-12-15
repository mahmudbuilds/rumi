import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  extractTrustedWebhookIp,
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
 * Novac Test API Official Webhook Endpoint.
 * 1. Validates trusted proxy source IP against 18.233.137.110 (configurable via NOVAC_WEBHOOK_ALLOWED_IPS).
 * 2. Never trusts raw webhook body alone — verifies via Novac Verify / Transfers API.
 * 3. Only attributes Virtual Account deposits from verified Novac API transfer details.
 * 4. Guards against late payments on settled/refunded pots and catches fulfillment errors cleanly.
 */
export async function POST(req: NextRequest) {
  const sourceIp = extractTrustedWebhookIp(req.headers);

  if (!isAllowedNovacWebhookIp(sourceIp)) {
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
    serverToken: createConvexServerToken(),
    eventType: "webhook_received",
    endpoint: "POST /api/webhooks/novac",
    reference: reference || undefined,
    status: isNovacSuccessfulStatus(notifyType) ? "success" : "pending",
    summary: `Received Novac webhook notify=${notify} type=${notifyType} from IP ${sourceIp || "local"}`,
    payloadPreview: JSON.stringify(payload).slice(0, 400),
  });

  // 1. Payout status webhooks (notify: "payout")
  if (notify === "payout" && reference) {
    try {
      const pot = await fetchQuery(api.pots.getByFulfillmentReference, {
        serverToken: createConvexServerToken(),
        reference,
      });

      if (pot && pot.fulfillment) {
        const transferCheck = await novac.getTransferStatus(reference);
        const remoteStatus = String(
          transferCheck.data?.status ?? notifyType,
        ).toLowerCase();

        const nextStatus = isNovacSuccessfulStatus(remoteStatus)
          ? ("successful" as const)
          : remoteStatus === "failed" || remoteStatus === "reversed"
            ? ("failed" as const)
            : ("pending" as const);

        await fetchMutation(api.pots.recordFulfillment, {
          serverToken: createConvexServerToken(),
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
          serverToken: createConvexServerToken(),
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
        serverToken: createConvexServerToken(),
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
        serverToken: createConvexServerToken(),
        transactionReference: reference,
      });

      if (existing) {
        // 2a. Hosted checkout contribution
        const verification = await novac.verifyPaymentReference(reference);
        const data = verification.data;
        const remoteRef = data?.transactionReference?.trim() ?? "";
        const remoteCurrency = data?.currency?.trim().toUpperCase() ?? "";
        const remoteDomain = data?.domain?.trim().toLowerCase() ?? "test";
        const verifiedAmount = Number(data?.amount);

        const isValid =
          verification.status === true &&
          isNovacSuccessfulStatus(data?.status) &&
          remoteRef === reference &&
          remoteCurrency === "NGN" &&
          remoteDomain === "test" &&
          Number.isFinite(verifiedAmount) &&
          verifiedAmount >= existing.contribution.expectedAmount;

        if (isValid) {
          const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
            serverToken: createConvexServerToken(),
            transactionReference: reference,
            amount: verifiedAmount,
            channel: data.channel || payload.data?.channel || "banktransfer",
            domain: "test",
          });

          if (recorded.latePayment) {
            await fetchMutation(api.audit.logEvent, {
              serverToken: createConvexServerToken(),
              potId: recorded.potId,
              potSlug: recorded.potSlug,
              eventType: "late_payment",
              endpoint: "POST /api/webhooks/novac",
              reference,
              status: "error",
              summary: `Late webhook payment NGN ${verifiedAmount.toLocaleString()} arrived after pot status became "${recorded.potStatus}" — not credited`,
            });
            return NextResponse.json({ received: true });
          }

          await fetchMutation(api.audit.logEvent, {
            serverToken: createConvexServerToken(),
            potId: recorded.potId,
            potSlug: recorded.potSlug,
            eventType: "checkout_verified",
            endpoint: `GET /api/v1/checkout/${reference}/verify`,
            reference,
            status: "success",
            summary: recorded.alreadyProcessed
              ? `Duplicate webhook safely skipped (idempotent) for ${reference}`
              : `Webhook server-verified NGN ${verifiedAmount.toLocaleString()} and updated pot`,
          });

          if (recorded.shouldFulfill) {
            try {
              await executePotFulfillment(recorded.potSlug);
            } catch (fulfillErr) {
              await fetchMutation(api.pots.recordFulfillment, {
                serverToken: createConvexServerToken(),
                potId: recorded.potId,
                fulfillment: {
                  reference: `ERR-${reference.slice(-12)}`,
                  status: "failed",
                  providerMessage:
                    fulfillErr instanceof Error
                      ? fulfillErr.message
                      : "Unexpected fulfillment error",
                  completedAt: Date.now(),
                  mode: "sandbox_simulated",
                },
              });
            }
          }
        }
      } else {
        // 2b. Dedicated Pot Virtual Account incoming bank transfer
        const verification = await novac.verifyPaymentReference(reference);
        const data = verification.data;
        const remoteCurrency = data?.currency?.trim().toUpperCase() ?? "";
        const remoteDomain = data?.domain?.trim().toLowerCase() ?? "test";
        const verifiedAmount = Number(data?.amount ?? 0);

        const isVerifiedSuccess =
          verification.status === true &&
          isNovacSuccessfulStatus(data?.status) &&
          remoteCurrency === "NGN" &&
          remoteDomain === "test" &&
          Number.isFinite(verifiedAmount) &&
          verifiedAmount > 0;

        // Strictly trust ONLY the verified transferDetail.accountNumber from Novac API
        const verifiedAccountNumber = data?.transferDetail?.accountNumber?.trim();

        if (isVerifiedSuccess && verifiedAccountNumber) {
          const matchedPot = await fetchQuery(api.pots.getByVirtualAccount, {
            serverToken: createConvexServerToken(),
            accountNumber: verifiedAccountNumber,
          });

          if (
            matchedPot &&
            matchedPot.virtualAccount?.accountNumber === verifiedAccountNumber
          ) {
            const originatorName =
              data.transferDetail?.originatorName ||
              data.customer?.name ||
              undefined;

            const verifiedRef = data.transactionReference?.trim() || reference;
            const recorded = await fetchMutation(
              api.pots.recordVirtualAccountDeposit,
              {
                serverToken: createConvexServerToken(),
                potId: matchedPot._id,
                transactionReference: verifiedRef,
                amount: verifiedAmount,
                originatorName,
                channel: data.channel || "banktransfer",
                domain: "test",
              },
            );

            if (recorded.latePayment) {
              await fetchMutation(api.audit.logEvent, {
                serverToken: createConvexServerToken(),
                potId: recorded.potId,
                potSlug: recorded.potSlug,
                eventType: "late_payment",
                endpoint: "POST /api/webhooks/novac (virtual-account)",
                reference: verifiedRef,
                status: "error",
                summary: `Late bank transfer NGN ${verifiedAmount.toLocaleString()} arrived on closed pot (${recorded.potStatus}) — not credited`,
              });
              return NextResponse.json({ received: true });
            }

            await fetchMutation(api.audit.logEvent, {
              serverToken: createConvexServerToken(),
              potId: recorded.potId,
              potSlug: recorded.potSlug,
              eventType: "virtual_account_deposit",
              endpoint: "POST /api/webhooks/novac (virtual-account)",
              reference: verifiedRef,
              status: "success",
              summary: recorded.alreadyProcessed
                ? `Duplicate virtual account deposit skipped (idempotent) for ${verifiedRef}`
                : `Credited NGN ${verifiedAmount.toLocaleString()} bank transfer${originatorName ? ` from ${originatorName}` : ""} to pot virtual account`,
              payloadPreview: JSON.stringify({
                accountNumber: verifiedAccountNumber,
                originatorName,
                amount: verifiedAmount,
                collectedAmount: recorded.collectedAmount,
                targetAmount: recorded.targetAmount,
              }),
            });

            if (recorded.shouldFulfill) {
              try {
                await executePotFulfillment(recorded.potSlug);
              } catch (fulfillErr) {
                await fetchMutation(api.pots.recordFulfillment, {
                  serverToken: createConvexServerToken(),
                  potId: recorded.potId,
                  fulfillment: {
                    reference: `ERR-${verifiedRef.slice(-12)}`,
                    status: "failed",
                    providerMessage:
                      fulfillErr instanceof Error
                        ? fulfillErr.message
                        : "Unexpected fulfillment error",
                    completedAt: Date.now(),
                    mode: "sandbox_simulated",
                  },
                });
              }
            }
          }
        }
      }
    } catch (err) {
      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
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
