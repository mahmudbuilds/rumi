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

/**
 * Triggers automatic bill purchase or bank payout once a pot hits 100% funded.
 * Always attempts the real Novac API first; if running in Test Mode without
 * funded test wallet balance or IP whitelist on Bills/Payouts, records the real
 * Novac response in the Audit Log and completes with an explicit sandbox fallback
 * so live hackathon demos remain uninterrupted.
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

      const token =
        res.data?.token || (isTestMode ? generateSandboxToken() : undefined);
      const units = res.data?.units
        ? `${res.data.units} kWh`
        : `${(pot.targetAmount / 209.5).toFixed(1)} kWh`;

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: "successful" as const,
        token,
        units,
        providerMessage:
          res.message || `${providerName} token generated via Novac Bills API`,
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
        status: "success",
        summary: `Purchased ${providerName} electricity (NGN ${pot.targetAmount.toLocaleString()}) for meter ${meterNumber}`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg =
        err instanceof NovacApiError
          ? `${err.message} (HTTP ${err.httpStatus})`
          : err instanceof Error
            ? err.message
            : "Electricity purchase error";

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
        await fetchMutation(api.pots.recordFulfillment, {
          potId: pot._id,
          fulfillment: {
            reference: ref,
            status: "failed",
            providerMessage: errMsg,
            completedAt: Date.now(),
            mode: "live_novac",
          },
        });
        return null;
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

      const fulfillment = {
        reference: res.data?.reference ?? ref,
        status: "successful" as const,
        providerMessage: `${planName} (${providerName}) sent to ${phoneNumber}`,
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
        status: "success",
        summary: `Purchased ${planName} for ${phoneNumber} via Novac Bills API`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg =
        err instanceof NovacApiError
          ? `${err.message} (HTTP ${err.httpStatus})`
          : err instanceof Error
            ? err.message
            : "Data purchase error";

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "bill_purchased",
        endpoint: "POST /api/v1/BillsPayment/initiatedatapurchase",
        reference: ref,
        status: isTestMode ? "pending" : "error",
        summary: `Novac Data API returned: ${errMsg}`,
      });

      const sandboxFulfillment = {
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
        fulfillment: sandboxFulfillment,
      });

      return sandboxFulfillment;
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

      const fulfillment = {
        reference: ref,
        status: "successful" as const,
        providerMessage: `Disbursed NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName})`,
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
        status: "success",
        summary: `Payout NGN ${pot.targetAmount.toLocaleString()} to ${accountName} (${bankName} ${accountNumber})`,
        payloadPreview: JSON.stringify(res).slice(0, 400),
      });

      return fulfillment;
    } catch (err) {
      const errMsg =
        err instanceof NovacApiError
          ? `${err.message} (HTTP ${err.httpStatus})`
          : err instanceof Error
            ? err.message
            : "Payout error";

      await fetchMutation(api.audit.logEvent, {
        potId: pot._id,
        potSlug: pot.slug,
        eventType: "payout_initiated",
        endpoint: "POST /api/v1/transfers",
        reference: ref,
        status: isTestMode ? "pending" : "error",
        summary: `Novac Transfers API returned: ${errMsg}`,
      });

      const sandboxFulfillment = {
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
        fulfillment: sandboxFulfillment,
      });

      return sandboxFulfillment;
    }
  }

  return null;
}
