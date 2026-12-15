import crypto from "node:crypto";

export interface NovacClientConfig {
  publicKey: string;
  secretKey: string;
  baseUrl?: string;
  billsBaseUrl?: string;
  timeoutMs?: number;
}

export type NovacPaymentStatus =
  | "pending"
  | "verification_pending"
  | "successful"
  | "success"
  | "failed"
  | "abandoned"
  | "reversed";

export function isNovacSuccessfulStatus(status: unknown): boolean {
  const normalized = String(status ?? "").trim().toLowerCase();
  return normalized === "successful" || normalized === "success";
}

export function isNovacPendingStatus(status: unknown): boolean {
  const normalized = String(status ?? "").trim().toLowerCase();
  return (
    normalized === "pending" ||
    normalized === "verification_pending" ||
    normalized === "processing" ||
    normalized === "initiated"
  );
}

export interface CheckoutCustomerData {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
}

export interface CheckoutCustomizationData {
  logoUrl?: string;
  paymentDescription?: string;
  checkoutModalTitle?: string;
}

export interface InitiateCheckoutParams {
  transactionReference?: string;
  amount: number;
  currency: "NGN" | string;
  redirectUrl?: string;
  allowedPaymentOptions?: string;
  metaData?: Record<string, unknown>;
  checkoutCustomerData: CheckoutCustomerData;
  checkoutCustomizationData?: CheckoutCustomizationData;
}

export interface InitiateCheckoutResponse {
  status: boolean;
  message: string;
  data: {
    transactionReference: string;
    amount: number;
    statusCode: string;
    statusMessage: string;
    publicKey: string;
    paymentRedirectUrl: string;
    collectionPaymentOptions?: string;
  };
}

export interface VerifyTransactionResponse {
  status: boolean;
  message: string;
  data: {
    status: NovacPaymentStatus;
    id?: number;
    transactionReference: string;
    amount: number;
    chargedAmount?: number;
    currency: string;
    transactionFee?: number;
    gatewayResponseCode?: string;
    gatewayResponseMessage?: string;
    domain: "test" | "live" | string;
    channel?: string;
    transactionType?: string;
    checkoutMetadata?: string;
    customer?: {
      id?: number;
      customerCode?: string;
      email?: string;
      name?: string;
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

export class NovacApiError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number,
    public readonly body: unknown,
  ) {
    super(message);
    this.name = "NovacApiError";
  }
}

/** Generate a valid 16-50 character unique transaction reference for Novac. */
export function generateNovacReference(prefix = "RUMI"): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, "").slice(0, 8) || "RUMI";
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `${cleanPrefix}-${ts}-${rand}`; // ~24-28 chars (strictly within 16-50)
}

export function isNovacLiveKey(key: string | undefined | null): boolean {
  const trimmed = key?.trim() ?? "";
  return trimmed.startsWith("nc_livepk_") || trimmed.startsWith("nc_livesk_");
}

export function isNovacConfigured(): {
  configured: boolean;
  hasPublicKey: boolean;
  hasSecretKey: boolean;
  mode: "test" | "unconfigured" | "live_blocked";
  liveKeyRejected: boolean;
} {
  const pk = process.env.NOVAC_PUBLIC_KEY?.trim() ?? "";
  const sk = process.env.NOVAC_SECRET_KEY?.trim() ?? "";

  if (isNovacLiveKey(pk) || isNovacLiveKey(sk)) {
    return {
      configured: false,
      hasPublicKey: false,
      hasSecretKey: false,
      mode: "live_blocked",
      liveKeyRejected: true,
    };
  }

  const validPk =
    pk.length > 10 &&
    !pk.includes("your_public_key_here") &&
    pk.startsWith("nc_testpk_");
  const validSk =
    sk.length > 10 &&
    !sk.includes("your_secret_key_here") &&
    sk.startsWith("nc_testsk_");

  return {
    configured: validPk && validSk,
    hasPublicKey: validPk,
    hasSecretKey: validSk,
    mode: validPk && validSk ? "test" : "unconfigured",
    liveKeyRejected: false,
  };
}

function normalizeIp(raw: string): string {
  return raw.trim().replace(/^::ffff:/, "");
}

/**
 * Extracts the trusted client IP from proxy headers without trusting the
 * client-spoofable leftmost entry of `X-Forwarded-For`.
 */
export function extractTrustedWebhookIp(headers: {
  get(name: string): string | null;
}): string {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded?.trim()) {
    const parts = vercelForwarded
      .split(",")
      .map(normalizeIp)
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp?.trim()) {
    return normalizeIp(cfIp);
  }

  const realIp = headers.get("x-real-ip");
  if (realIp?.trim()) {
    return normalizeIp(realIp);
  }

  const xff = headers.get("x-forwarded-for");
  if (xff?.trim()) {
    const parts = xff.split(",").map(normalizeIp).filter(Boolean);
    // Rightmost IP is appended by the immediate reverse proxy; leftmost is client-spoofable
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return "";
}

/** Validate incoming Novac webhook source IP against 18.233.137.110 (or NOVAC_WEBHOOK_ALLOWED_IPS). */
export function isAllowedNovacWebhookIp(
  rawIp: string | undefined | null,
): boolean {
  const configured = (
    process.env.NOVAC_WEBHOOK_ALLOWED_IPS || "18.233.137.110"
  )
    .split(",")
    .map((ip) => normalizeIp(ip))
    .filter(Boolean);

  if (configured.includes("*")) return true;
  if (!rawIp) return false;
  const parts = rawIp.split(",").map(normalizeIp).filter(Boolean);
  const candidateIp = parts[parts.length - 1] ?? "";
  return Boolean(candidateIp) && configured.includes(candidateIp);
}

export class NovacClient {
  private readonly publicKey: string;
  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly billsBaseUrl: string;
  private readonly timeoutMs: number;

  constructor(config?: Partial<NovacClientConfig>) {
    this.publicKey = config?.publicKey ?? process.env.NOVAC_PUBLIC_KEY ?? "";
    this.secretKey = config?.secretKey ?? process.env.NOVAC_SECRET_KEY ?? "";
    this.baseUrl = (
      config?.baseUrl ??
      process.env.NOVAC_BASE_URL ??
      "https://api.novacpayment.com"
    ).replace(/\/+$/, "");
    this.billsBaseUrl = (
      config?.billsBaseUrl ??
      process.env.NOVAC_BILLS_BASE_URL ??
      "https://integrations.novacpayment.com"
    ).replace(/\/+$/, "");
    this.timeoutMs = config?.timeoutMs ?? 20_000;
  }

  private async request<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    opts: { keyType: "public" | "secret"; body?: unknown; bills?: boolean },
  ): Promise<T> {
    const key = (opts.keyType === "public" ? this.publicKey : this.secretKey).trim();
    if (isNovacLiveKey(key)) {
      throw new NovacApiError(
        "This project is locked to the Novac Test API only (nc_testpk_ / nc_testsk_). Live keys are blocked.",
        403,
        null,
      );
    }
    if (!key || key.includes("your_") || !key.startsWith("nc_test")) {
      throw new NovacApiError(
        `Missing Novac test ${opts.keyType} key. Add NOVAC_${opts.keyType.toUpperCase()}_KEY (nc_test...) to .env.local.`,
        503,
        null,
      );
    }

    const host = opts.bills ? this.billsBaseUrl : this.baseUrl;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${host}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });

      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        // Keep raw text when response is not JSON
      }

      if (!res.ok) {
        const msg =
          typeof parsed === "object" &&
          parsed !== null &&
          "message" in parsed &&
          typeof (parsed as { message: unknown }).message === "string"
            ? (parsed as { message: string }).message
            : `Novac HTTP ${res.status}`;
        throw new NovacApiError(msg, res.status, parsed);
      }

      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- Checkout & Verification ----

  async initiateCheckout(
    params: InitiateCheckoutParams,
  ): Promise<InitiateCheckoutResponse> {
    const transactionReference =
      params.transactionReference ?? generateNovacReference("RUMI");
    if (
      transactionReference.length < 16 ||
      transactionReference.length > 50
    ) {
      throw new Error(
        "Novac transactionReference must be between 16 and 50 characters.",
      );
    }
    if (params.amount < 1) {
      throw new Error("Novac amount must be >= 1 in major currency units.");
    }

    return this.request<InitiateCheckoutResponse>("POST", "/api/v1/initiate", {
      keyType: "public",
      body: {
        transactionReference,
        amount: params.amount,
        currency: params.currency,
        metaData: params.metaData ? JSON.stringify(params.metaData) : "",
        redirectUrl: params.redirectUrl ?? "",
        allowedPaymentOptions:
          params.allowedPaymentOptions ?? "CARD,PWBT,USSD,OPAY,PALMPAY",
        checkoutCustomerData: params.checkoutCustomerData,
        checkoutCustomizationData: params.checkoutCustomizationData ?? {
          logoUrl: "",
          paymentDescription: "Rumi Group Pot Share",
          checkoutModalTitle: "Rumi",
        },
      },
    });
  }

  async verifyCheckoutTransaction(
    transactionRef: string,
  ): Promise<VerifyTransactionResponse> {
    return this.request<VerifyTransactionResponse>(
      "GET",
      `/api/v1/checkout/${encodeURIComponent(transactionRef)}/verify`,
      { keyType: "secret" },
    );
  }

  async verifyTransaction(
    transactionRef: string,
  ): Promise<VerifyTransactionResponse> {
    return this.request<VerifyTransactionResponse>(
      "GET",
      `/api/v1/transaction/${encodeURIComponent(transactionRef)}/verify`,
      { keyType: "secret" },
    );
  }

  /**
   * Verifies either a hosted checkout reference or a direct collection / VA
   * bank-transfer reference by trying checkout verify first, then falling back
   * to transaction verify if checkout verify errors or has not yet settled.
   */
  async verifyPaymentReference(
    transactionRef: string,
  ): Promise<VerifyTransactionResponse> {
    let checkoutRes: VerifyTransactionResponse | null = null;
    try {
      const res = await this.verifyCheckoutTransaction(transactionRef);
      if (res.status && res.data) {
        if (isNovacSuccessfulStatus(res.data.status)) {
          return res;
        }
        checkoutRes = res;
      }
    } catch {
      // Fall through to general transaction verify endpoint
    }

    try {
      const txRes = await this.verifyTransaction(transactionRef);
      if (txRes.status && txRes.data) {
        if (isNovacSuccessfulStatus(txRes.data.status) || !checkoutRes) {
          return txRes;
        }
      }
      return checkoutRes ?? txRes;
    } catch (err) {
      if (checkoutRes) {
        return checkoutRes;
      }
      throw err;
    }
  }

  async getWalletBalance(currency: "NGN" | "GHS" | "KES" | "USD" = "NGN") {
    return this.request<{
      success: boolean;
      message: string;
      data?: { currency: string; balance: number };
    }>("GET", `/api/v1/balance/${encodeURIComponent(currency)}`, {
      keyType: "secret",
    });
  }

  async getTransferStatus(reference: string) {
    return this.request<{
      success: boolean;
      message: string;
      data?: {
        reference?: string;
        status?: string;
        sessionId?: string;
        fee?: number | string;
        amount?: number | string;
        providerResponseMessage?: string;
      };
    }>("GET", `/api/v1/transfers/${encodeURIComponent(reference)}`, {
      keyType: "secret",
    });
  }

  // ---- Payouts & Bank Verification ----

  async getPayoutBanks(countryCode: "NG" | "GH" | "KE" = "NG") {
    return this.request<{
      success: boolean;
      message: string;
      currency: string;
      data: Array<{ bank_name: string; bank_code: string }>;
    }>("GET", `/api/v1/banks/${encodeURIComponent(countryCode)}`, {
      keyType: "secret",
    });
  }

  async verifyBankAccount(
    bankCode: string,
    accountNumber: string,
    currency = "NGN",
  ) {
    return this.request<{
      success: boolean;
      message: string;
      data: string;
    }>("POST", "/api/v1/banks/account/verify", {
      keyType: "secret",
      body: {
        bank_code: bankCode,
        account_number: accountNumber,
        currency,
      },
    });
  }

  async initiatePayout(params: {
    currency: string;
    amount: number;
    bankCode: string;
    bankName?: string;
    accountNumber: string;
    accountName?: string;
    narration: string;
    reference?: string;
    metaData?: Record<string, unknown>;
  }) {
    const reference = params.reference ?? generateNovacReference("PAY");
    return this.request<{
      success: boolean;
      message: string;
      data?: Record<string, unknown>;
    }>("POST", "/api/v1/transfers", {
      keyType: "secret",
      body: {
        currency: params.currency,
        amount: params.amount,
        bankCode: params.bankCode,
        bankName: params.bankName ?? "",
        accountNumber: params.accountNumber,
        accountName: params.accountName ?? "",
        narration: params.narration,
        reference,
        metaData: params.metaData ? JSON.stringify(params.metaData) : "",
      },
    });
  }

  // ---- Virtual Accounts ----

  async getVirtualAccountBanks(currency: "NGN" | "GHS" = "NGN") {
    return this.request<{
      status: boolean;
      message: string;
      data: Array<{ bankCode: string; bankName: string }>;
    }>(
      "GET",
      `/api/v1/virtual-accounts/bank-list?currency=${encodeURIComponent(currency)}`,
      { keyType: "secret" },
    );
  }

  async createVirtualAccount(params: {
    reference?: string;
    amount?: number;
    accountType: "reserved" | "checkout";
    accountName: string;
    bankCode: string;
    firstName: string;
    lastName: string;
    customerEmail: string;
    expiryInMinutes?: number;
  }) {
    return this.request<{
      status: boolean;
      message: string;
      data: {
        accountNumber: string;
        accountName: string;
        bankCode: string;
        bankName: string;
        accountType: string;
        reference: string;
      };
    }>("POST", "/api/v1/virtual-account", {
      keyType: "secret",
      body: {
        reference: params.reference ?? generateNovacReference("VA"),
        amount: params.amount ?? 0,
        accountType: params.accountType,
        accountName: params.accountName,
        bankCode: params.bankCode,
        firstName: params.firstName,
        lastName: params.lastName,
        customerEmail: params.customerEmail,
        expiryInMinutes: params.expiryInMinutes ?? 60,
      },
    });
  }

  // ---- Refunds ----

  async fullRefund(reference: string, customerNote = "", merchantNote = "") {
    return this.request<{
      status: boolean;
      message: string;
      data?: {
        refundReference?: string;
        status?: string;
        amount?: string | number;
      };
    }>("POST", "/api/v1/refund", {
      keyType: "secret",
      body: {
        reference,
        customer_note: customerNote,
        merchant_note: merchantNote,
      },
    });
  }

  // ---- Bills Payment API (integrations.novacpayment.com) ----

  async getBillProviders(type: "airtime" | "data" | "electricity") {
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        type: string;
        billsPaymentProviders: Array<{
          name: string;
          code: string;
          imageUrl?: string;
        }>;
      };
    }>(
      "GET",
      `/api/v1/BillsPayment/providerdetailsbytype?type=${encodeURIComponent(type)}`,
      { keyType: "secret", bills: true },
    );
  }

  async getDataPlans(serviceId: string) {
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        dataPlans: Array<{
          amount: number;
          databundle: string;
          productId: string;
          validity?: string;
        }>;
      };
    }>(
      "GET",
      `/api/v1/BillsPayment/dataplans?serviceId=${encodeURIComponent(serviceId)}`,
      { keyType: "secret", bills: true },
    );
  }

  async validateElectricityMeter(serviceId: string, customerAccountId: string) {
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        detail?: {
          name?: string;
          address?: string;
          meterNumber?: string;
          accountId?: string;
          providerRef?: string;
          minimumAmount?: number;
        };
      };
    }>("POST", "/api/v1/BillsPayment/validatemeternumber", {
      keyType: "secret",
      bills: true,
      body: { serviceId, customerAccountId },
    });
  }

  async purchaseElectricity(params: {
    serviceId: string;
    amount: number;
    customerName: string;
    customerAddress: string;
    customerAccountId: string;
    meterType: "prepaid" | "postpaid";
    reference?: string;
  }) {
    const reference = params.reference ?? generateNovacReference("ELC");
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        token?: string;
        units?: string | number;
        fee?: number;
        status?: string;
        reference?: string;
      };
    }>("POST", "/api/v1/BillsPayment/initiateelectricitypurchase", {
      keyType: "secret",
      bills: true,
      body: { ...params, reference },
    });
  }

  async purchaseData(params: {
    serviceId: string;
    productId: string;
    phoneNumber: string;
    amount: number;
    reference?: string;
  }) {
    const reference = params.reference ?? generateNovacReference("DAT");
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        status?: string;
        reference?: string;
      };
    }>("POST", "/api/v1/BillsPayment/initiatedatapurchase", {
      keyType: "secret",
      bills: true,
      body: { ...params, reference },
    });
  }

  async getBillTransactionDetails(reference: string) {
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: {
        reference?: string;
        status?: string;
        amount?: number;
        fee?: number;
        recipient?: string;
        domain?: string;
        token?: string;
        units?: string | number;
        processingResponseCode?: string;
        processingResponseMessage?: string;
      };
    }>(
      "GET",
      `/api/v1/BillsPayment/details?reference=${encodeURIComponent(reference)}`,
      { keyType: "secret", bills: true },
    );
  }

  async getBillsBalance(currencyCode: "NGN" | string = "NGN") {
    return this.request<{
      code: number;
      status: string;
      message: string;
      data?: { balance?: number; currency?: string };
    }>(
      "GET",
      `/api/v1/External/balance/${encodeURIComponent(currencyCode)}`,
      { keyType: "secret", bills: true },
    );
  }
}

export const novac = new NovacClient();
