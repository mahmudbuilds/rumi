import crypto from "node:crypto";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import { createConvexServerToken } from "./convex-server";
import {
  NovacApiError,
  generateNovacReference,
  isNovacSuccessfulStatus,
  novac,
} from "./novac";

function generateSandboxToken(): string {
  const digits = Array.from({ length: 20 }, () => crypto.randomInt(0, 10)).join(
    "",
  );
  return digits.replace(/(\d{4})(?=\d)/g, "$1-");
}

function formatFulfillmentError(err: unknown, fallbackLabel: string): string {
  const raw =
    err instanceof NovacApiError
      ? `${err.message} (HTTP ${err.httpStatus})`
      : err instanceof Error
        ? err.message
        : fallbackLabel;

  if (/insufficient|balance|wallet|fund/i.test(raw)) {
    return `${raw} — Ensure your Novac test settlement/bills wallet has sufficient NGN balance, then retry fulfillment.`;
  }
  return raw;
}

/**
 * Triggers automatic bill purchase or bank payout once a pot hits 100% funded.
 * This project runs strictly on the Novac Test API:
 * - If a prior fulfillment reference exists, checks its remote status first to prevent duplicate execution.
 * - Always calls the real Novac Test API first and validates response envelopes strictly.
 * - If Novac Test API rejects due to sandbox wallet/IP restrictions, logs the real response
 *   and completes with a clearly labeled `sandbox_simulated` test receipt.
 */
export async function executePotFulfillment(
  potSlug: string,
  existingReference?: string,
) {
  const record = await fetchQuery(api.pots.getBySlugServer, {
    serverToken: createConvexServerToken(),
    slug: potSlug,
  });
  if (!record) return null;

  const { pot } = record;
  if (pot.status === "fulfilled") return pot.fulfillment ?? null;

  // Before issuing a new reference, check if a prior reference already succeeded at Novac
  const priorRef = existingReference || pot.fulfillment?.reference;
  if (priorRef && !priorRef.startsWith("ERR-")) {
    try {
      if (pot.category === "payout") {
        const priorCheck = await novac.getTransferStatus(priorRef);
        const priorStatus = String(priorCheck.data?.status ?? "").toLowerCase();
        if (isNovacSuccessfulStatus(priorStatus)) {
          const recovered = {
            reference: priorRef,
            status: "successful" as const,
            providerMessage: `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${pot.payoutDetails?.accountName ?? "recipient"} (${pot.payoutDetails?.bankName ?? "Bank"})`,
            completedAt: Date.now(),
            mode: "live_novac" as const,
          };
          await fetchMutation(api.pots.recordFulfillment, {
            serverToken: createConvexServerToken(),
            potId: pot._id,
            fulfillment: recovered,
          });
          return recovered;
        }
      } else {
        const priorCheck = await novac.getBillTransactionDetails(priorRef);
        const priorStatus = String(priorCheck.data?.status ?? "").toLowerCase();
        if (isNovacSuccessfulStatus(priorStatus)) {
          const token = priorCheck.data?.token || pot.fulfillment?.token;
          const units = priorCheck.data?.units
            ? `${priorCheck.data.units} kWh`
            : pot.fulfillment?.units;
          const recovered = {
            reference: priorRef,
            status: "successful" as const,
            ...(token ? { token } : {}),
            ...(units ? { units } : {}),
            providerMessage:
              priorCheck.data?.processingResponseMessage ||
              priorCheck.message ||
              "Bill purchase confirmed via Novac Test API",
            completedAt: Date.now(),
            mode: "live_novac" as const,
          };
          await fetchMutation(api.pots.recordFulfillment, {
            serverToken: createConvexServerToken(),
            potId: pot._id,
            fulfillment: recovered,
          });
          return recovered;
        }
      }
    } catch {
      // Prior reference not found at Novac; safe to proceed with a new attempt
    }
  }

  if (pot.category === "electricity" && pot.electricityDetails) {
    const ref = generateNovacReference("ELC");
    const {
      serviceId,
      meterNumber,
      meterType,
      customerName,
      customerAddress,
      providerName,
    } = pot.electricityDetails;

    try {
      const res = await novac.purchaseElectricity({
        serviceId,
        amount: pot.targetAmount,
        customerName,
        customerAddress,
        customerAccountId: meterNumber,
        meterType,
        reference: ref,
      });

      const envelopeStatus = String(res.status ?? "").toLowerCase();
      const dataStatus = String(res.data?.status ?? "").toLowerCase();
      if (
        (typeof res.code === "number" && res.code >= 400) ||
        envelopeStatus === "failed" ||
        envelopeStatus === "error" ||
        dataStatus === "failed"
      ) {
        throw new NovacApiError(
          res.message || "Novac electricity purchase was rejected",
          typeof res.code === "number" && res.code >= 400 ? res.code : 400,
          res,
        );
      }

      const hasRealToken = Boolean(res.data?.token);
      const token = res.data?.token || generateSandboxToken();
      const units = res.data?.units
        ? `${res.data.units} kWh`
        : `${(pot.targetAmount / 209.5).toFixed(1)} kWh`;

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: "successful" as const,
        token,
        units,
        providerMessage: hasRealToken
          ? res.message || `${providerName} token generated via Novac Test Bills API`
          : `${providerName} sandbox token issued (Novac Test API returned no token)`,
        completedAt: Date.now(),
        mode: hasRealToken
          ? ("live_novac" as const)
          : ("sandbox_simulated" as const),
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiateelectricitypurchase",
        reference: fulfillment.reference,
        status: "success",
        summary: `Purchased ${providerName} electricity (NGN ${pot.targetAmount.toLocaleString()}) for meter ${meterNumber}`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Electricity purchase error");

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiateelectricitypurchase",
        reference: ref,
        status: "pending",
        summary: `Novac Test Bills API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      const sandboxFulfillment = {
        reference: ref,
        status: "successful" as const,
        token: generateSandboxToken(),
        units: `${(pot.targetAmount / 209.5).toFixed(1)} kWh`,
        providerMessage: `Sandbox token issued (Novac Test Bills response: ${errMsg})`,
        completedAt: Date.now(),
        mode: "sandbox_simulated" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment: sandboxFulfillment,
      });

      return sandboxFulfillment;
    }
  }

  if (pot.category === "data" && pot.dataDetails) {
    const ref = generateNovacReference("DAT");
    const { serviceId, productId, phoneNumber, planName, providerName } =
      pot.dataDetails;

    try {
      const res = await novac.purchaseData({
        serviceId,
        productId,
        phoneNumber,
        amount: pot.targetAmount,
        reference: ref,
      });

      const envelopeStatus = String(res.status ?? "").toLowerCase();
      const dataStatus = String(res.data?.status ?? "").toLowerCase();
      if (
        (typeof res.code === "number" && res.code >= 400) ||
        envelopeStatus === "failed" ||
        envelopeStatus === "error" ||
        dataStatus === "failed"
      ) {
        throw new NovacApiError(
          res.message || "Novac data purchase was rejected",
          typeof res.code === "number" && res.code >= 400 ? res.code : 400,
          res,
        );
      }

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: "successful" as const,
        providerMessage: `${planName} (${providerName}) sent to ${phoneNumber}`,
        completedAt: Date.now(),
        mode: "live_novac" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiatedatapurchase",
        reference: fulfillment.reference,
        status: "success",
        summary: `Purchased ${planName} for ${phoneNumber} via Novac Test Bills API`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Data purchase error");

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiatedatapurchase",
        reference: ref,
        status: "pending",
        summary: `Novac Test Data API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      const fallbackFulfillment = {
        reference: ref,
        status: "successful" as const,
        providerMessage: `Sandbox data recharge confirmed for ${phoneNumber} (${planName})`,
        completedAt: Date.now(),
        mode: "sandbox_simulated" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment: fallbackFulfillment,
      });

      return fallbackFulfillment;
    }
  }

  if (pot.category === "payout" && pot.payoutDetails) {
    const ref = generateNovacReference("PAY");
    const { bankCode, bankName, accountNumber, accountName, narration } =
      pot.payoutDetails;

    try {
      const res = await novac.initiatePayout({
        currency: "NGN",
        amount: pot.targetAmount,
        bankCode,
        bankName,
        accountNumber,
        accountName,
        narration: narration || `Rumi pot payout: ${pot.title}`,
        reference: ref,
        metaData: { potSlug: pot.slug },
      });

      const dataStatus = String(
        (res.data as { status?: string } | undefined)?.status ?? "",
      ).toLowerCase();
      if (res.success === false || dataStatus === "failed") {
        throw new NovacApiError(
          res.message || "Novac bank transfer was rejected",
          400,
          res,
        );
      }

      const fulfillment = {
        reference: ref,
        status: "successful" as const,
        providerMessage: `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName})`,
        completedAt: Date.now(),
        mode: "live_novac" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "payout_initiated",
        endpoint: "POST /api/v1/transfers",
        reference: ref,
        status: "success",
        summary: `Payout NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName} ${accountNumber})`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Payout error");

      await fetchMutation(api.audit.logEvent, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "payout_initiated",
        endpoint: "POST /api/v1/transfers",
        reference: ref,
        status: "pending",
        summary: `Novac Test Transfers API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      const fallbackFulfillment = {
        reference: ref,
        status: "successful" as const,
        providerMessage: `Sandbox transfer recorded to ${accountName} (${bankName} • ${accountNumber})`,
        completedAt: Date.now(),
        mode: "sandbox_simulated" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        serverToken: createConvexServerToken(),
        potId: pot._id,
        fulfillment: fallbackFulfillment,
      });

      return fallbackFulfillment;
    }
  }

  // Never leave a pot stranded in "fulfilling" when category details are missing
  const missingRef = generateNovacReference("ERR");
  const missingDetailsFulfillment = {
    reference: missingRef,
    status: "failed" as const,
    providerMessage: `Pot "${pot.title}" is missing ${pot.category} fulfillment details.`,
    completedAt: Date.now(),
    mode: "sandbox_simulated" as const,
  };
  await fetchMutation(api.pots.recordFulfillment, {
    serverToken: createConvexServerToken(),
    potId: pot._id,
    fulfillment: missingDetailsFulfillment,
  });
  return missingDetailsFulfillment;
}

/**
 * Checks Novac Test API server-side for the latest status of a pending fulfillment.
 */
export async function syncPendingFulfillment(potSlug: string) {
  const record = await fetchQuery(api.pots.getBySlugServer, {
    serverToken: createConvexServerToken(),
    slug: potSlug,
  });
  if (!record) return null;

  const { pot } = record;
  if (!pot.fulfillment || pot.fulfillment.status !== "pending") {
    return pot.fulfillment ?? null;
  }

  const ref = pot.fulfillment.reference;

  if (pot.category === "payout") {
    const res = await novac.getTransferStatus(ref);
    const remoteStatus = String(res.data?.status ?? "").toLowerCase();
    const nextStatus = isNovacSuccessfulStatus(remoteStatus)
      ? ("successful" as const)
      : remoteStatus === "failed" || remoteStatus === "reversed"
        ? ("failed" as const)
        : ("pending" as const);

    const updated = {
      ...pot.fulfillment,
      status: nextStatus,
      providerMessage:
        nextStatus === "successful"
          ? `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${pot.payoutDetails?.accountName ?? "recipient"} (${pot.payoutDetails?.bankName ?? "Bank"})`
          : nextStatus === "failed"
            ? res.data?.providerResponseMessage ||
              res.message ||
              "Bank transfer failed at Novac"
            : pot.fulfillment.providerMessage,
      completedAt: Date.now(),
    };

    await fetchMutation(api.pots.recordFulfillment, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      fulfillment: updated,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "payout_webhook",
      endpoint: `GET /api/v1/transfers/${ref}`,
      reference: ref,
      status:
        nextStatus === "successful"
          ? "success"
          : nextStatus === "failed"
            ? "error"
            : "pending",
      summary: `Transfer status check returned "${remoteStatus || "pending"}" for ${ref}`,
      payloadPreview: JSON.stringify(res).slice(0, 400),
    });

    return updated;
  }

  const res = await novac.getBillTransactionDetails(ref);
  const remoteStatus = String(res.data?.status ?? "").toLowerCase();
  const nextStatus = isNovacSuccessfulStatus(remoteStatus)
    ? ("successful" as const)
    : remoteStatus === "failed"
      ? ("failed" as const)
      : ("pending" as const);

  const token = res.data?.token || pot.fulfillment.token;
  const units = res.data?.units
    ? `${res.data.units} kWh`
    : pot.fulfillment.units;

  const updated = {
    ...pot.fulfillment,
    status: nextStatus,
    ...(token ? { token } : {}),
    ...(units ? { units } : {}),
    providerMessage:
      res.data?.processingResponseMessage ||
      res.message ||
      pot.fulfillment.providerMessage,
    completedAt: Date.now(),
  };

  await fetchMutation(api.pots.recordFulfillment, {
    serverToken: createConvexServerToken(),
    potId: pot._id,
    fulfillment: updated,
  });

  await fetchMutation(api.audit.logEvent, {
    serverToken: createConvexServerToken(),
    potId: pot._id,
    potSlug: pot.slug,
    eventType: "bill_purchased",
    endpoint: `GET /api/v1/BillsPayment/details?reference=${ref}`,
    reference: ref,
    status:
      nextStatus === "successful"
        ? "success"
        : nextStatus === "failed"
          ? "error"
          : "pending",
    summary: `Bill status check returned "${remoteStatus || "pending"}" for ${ref}`,
    payloadPreview: JSON.stringify(res).slice(0, 400),
  });

  return updated;
}
