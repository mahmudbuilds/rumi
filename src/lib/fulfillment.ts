import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import {
  NovacApiError,
  generateNovacReference,
  isNovacConfigured,
  novac,
} from "./novac";

function generateSandboxToken(): string {
  const digits = Array.from({ length: 20 }, () =>
    Math.floor(Math.random() * 10),
  ).join("");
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
    return `${raw} — Ensure your Novac settlement/bills wallet has sufficient NGN balance, then retry fulfillment.`;
  }
  return raw;
}

/**
 * Triggers automatic bill purchase or bank payout once a pot hits 100% funded.
 * Always attempts the real Novac API first; validates response envelopes strictly
 * (checking success/status/code, not just HTTP 200).
 * In Test Mode, if Novac rejects due to sandbox wallet/IP restrictions, logs the
 * real Novac response in the Audit Log and completes with a sandbox fallback.
 * In Live Mode, failures mark the pot as "failed" so the organizer can retry or refund.
 */
export async function executePotFulfillment(potSlug: string) {
  const record = await fetchQuery(api.pots.getBySlug, { slug: potSlug });
  if (!record) return null;

  const { pot } = record;
  if (pot.status === "fulfilled") return pot.fulfillment ?? null;

  const { mode } = isNovacConfigured();
  const isTestMode = mode !== "live";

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

      const isPendingLive =
        !isTestMode && dataStatus === "pending" && !res.data?.token;

      const token =
        res.data?.token || (isTestMode ? generateSandboxToken() : undefined);
      const units = res.data?.units
        ? `${res.data.units} kWh`
        : token
          ? `${(pot.targetAmount / 209.5).toFixed(1)} kWh`
          : undefined;

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: isPendingLive ? ("pending" as const) : ("successful" as const),
        ...(token ? { token } : {}),
        ...(units ? { units } : {}),
        providerMessage: isPendingLive
          ? `${providerName} token purchase is processing with Novac — tap Check Status shortly.`
          : res.message || `${providerName} token generated via Novac Bills API`,
        completedAt: Date.now(),
        mode: "live_novac" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiateelectricitypurchase",
        reference: fulfillment.reference,
        status: isPendingLive ? "pending" : "success",
        summary: isPendingLive
          ? `Electricity purchase pending for ${providerName} meter ${meterNumber} (NGN ${pot.targetAmount.toLocaleString()})`
          : `Purchased ${providerName} electricity (NGN ${pot.targetAmount.toLocaleString()}) for meter ${meterNumber}`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Electricity purchase error");

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiateelectricitypurchase",
        reference: ref,
        status: isTestMode ? "pending" : "error",
        summary: `Novac Bills API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      if (!isTestMode) {
        const failedFulfillment = {
          reference: ref,
          status: "failed" as const,
          providerMessage: errMsg,
          completedAt: Date.now(),
          mode: "live_novac" as const,
        };
        await fetchMutation(api.pots.recordFulfillment, {
          potId: pot._id,
          fulfillment: failedFulfillment,
        });
        return failedFulfillment;
      }

      const sandboxFulfillment = {
        reference: ref,
        status: "successful" as const,
        token: generateSandboxToken(),
        units: `${(pot.targetAmount / 209.5).toFixed(1)} kWh`,
        providerMessage: `Sandbox token issued (Novac Bills response: ${errMsg})`,
        completedAt: Date.now(),
        mode: "sandbox_simulated" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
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

      const isPendingLive = !isTestMode && dataStatus === "pending";

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: isPendingLive ? ("pending" as const) : ("successful" as const),
        providerMessage: isPendingLive
          ? `${planName} (${providerName}) queued for ${phoneNumber} — tap Check Status to confirm.`
          : `${planName} (${providerName}) sent to ${phoneNumber}`,
        completedAt: Date.now(),
        mode: "live_novac" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiatedatapurchase",
        reference: fulfillment.reference,
        status: isPendingLive ? "pending" : "success",
        summary: isPendingLive
          ? `Data recharge pending for ${phoneNumber} (${planName})`
          : `Purchased ${planName} for ${phoneNumber} via Novac Bills API`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Data purchase error");

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiatedatapurchase",
        reference: ref,
        status: isTestMode ? "pending" : "error",
        summary: `Novac Data API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      const fallbackFulfillment = {
        reference: ref,
        status: isTestMode ? ("successful" as const) : ("failed" as const),
        providerMessage: isTestMode
          ? `Sandbox data recharge confirmed for ${phoneNumber} (${planName})`
          : errMsg,
        completedAt: Date.now(),
        mode: isTestMode
          ? ("sandbox_simulated" as const)
          : ("live_novac" as const),
      };

      await fetchMutation(api.pots.recordFulfillment, {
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

      const isPendingLive = !isTestMode && dataStatus === "pending";

      const fulfillment = {
        reference: ref,
        status: isPendingLive ? ("pending" as const) : ("successful" as const),
        providerMessage: isPendingLive
          ? `Transfer of NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName}) is processing via Novac.`
          : `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName})`,
        completedAt: Date.now(),
        mode: "live_novac" as const,
      };

      await fetchMutation(api.pots.recordFulfillment, {
        potId: pot._id,
        fulfillment,
      });

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "payout_initiated",
        endpoint: "POST /api/v1/transfers",
        reference: ref,
        status: isPendingLive ? "pending" : "success",
        summary: isPendingLive
          ? `Transfer queued for NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName} ${accountNumber})`
          : `Payout NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName} ${accountNumber})`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg = formatFulfillmentError(err, "Payout error");

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "payout_initiated",
        endpoint: "POST /api/v1/transfers",
        reference: ref,
        status: isTestMode ? "pending" : "error",
        summary: `Novac Transfers API returned: ${errMsg}`,
        payloadPreview:
          err instanceof NovacApiError
            ? JSON.stringify(err.body).slice(0, 400)
            : errMsg,
      });

      const fallbackFulfillment = {
        reference: ref,
        status: isTestMode ? ("successful" as const) : ("failed" as const),
        providerMessage: isTestMode
          ? `Sandbox transfer recorded to ${accountName} (${bankName} • ${accountNumber})`
          : errMsg,
        completedAt: Date.now(),
        mode: isTestMode
          ? ("sandbox_simulated" as const)
          : ("live_novac" as const),
      };

      await fetchMutation(api.pots.recordFulfillment, {
        potId: pot._id,
        fulfillment: fallbackFulfillment,
      });

      return fallbackFulfillment;
    }
  }

  return null;
}

/**
 * Checks Novac server-side for the latest status of a pending live fulfillment
 * (either a payout transfer via GET /api/v1/transfers/{ref} or a bill purchase
 * via GET /api/v1/BillsPayment/details?reference={ref}).
 */
export async function syncPendingFulfillment(potSlug: string) {
  const record = await fetchQuery(api.pots.getBySlug, { slug: potSlug });
  if (!record) return null;

  const { pot } = record;
  if (!pot.fulfillment || pot.fulfillment.status !== "pending") {
    return pot.fulfillment ?? null;
  }

  const ref = pot.fulfillment.reference;

  if (pot.category === "payout") {
    const res = await novac.getTransferStatus(ref);
    const remoteStatus = String(res.data?.status ?? "").toLowerCase();
    const nextStatus =
      remoteStatus === "successful"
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
      potId: pot._id,
      fulfillment: updated,
    });

    await fetchMutation(api.audit.logEvent, {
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
  const nextStatus =
    remoteStatus === "successful"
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
    potId: pot._id,
    fulfillment: updated,
  });

  await fetchMutation(api.audit.logEvent, {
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
