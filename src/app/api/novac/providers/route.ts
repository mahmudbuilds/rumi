import { NextRequest, NextResponse } from "next/server";
import { isNovacConfigured, novac } from "@/lib/novac";
import {
  type CatalogBank,
  type CatalogBillProvider,
  type CatalogDataPlan,
  NIGERIAN_BANKS,
  NIGERIAN_DATA_PROVIDERS,
  NIGERIAN_ELECTRICITY_PROVIDERS,
  getFallbackDataPlansForService,
  sortBanksAlphabetically,
  sortBillProvidersAlphabetically,
  sortDataPlansByAmount,
} from "@/lib/nigeria-catalog";

type RawRecord = Record<string, unknown>;

function normalizeLiveDataPlans(payload: unknown): CatalogDataPlan[] {
  const root = payload as { data?: unknown } | null | undefined;
  const data = root?.data;
  const rawList: unknown[] = Array.isArray(data)
    ? data
    : Array.isArray((data as RawRecord | undefined)?.dataPlans)
      ? ((data as RawRecord).dataPlans as unknown[])
      : Array.isArray((data as RawRecord | undefined)?.plans)
        ? ((data as RawRecord).plans as unknown[])
        : [];

  const normalized: CatalogDataPlan[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const row = item as RawRecord;
    const productId = String(
      row.productId ?? row.product_id ?? row.code ?? row.id ?? "",
    ).trim();
    const amount = Number(row.amount ?? row.price ?? row.cost ?? 0);
    const databundle = String(
      row.databundle ??
        row.dataBundle ??
        row.bundle ??
        row.planName ??
        row.name ??
        row.description ??
        "",
    ).trim();
    const validityRaw = row.validity ?? row.duration ?? row.period;
    const validity = validityRaw ? String(validityRaw).trim() : undefined;

    if (!productId || !Number.isFinite(amount) || amount <= 0) continue;
    normalized.push({
      productId,
      amount,
      databundle: databundle || productId,
      ...(validity ? { validity } : {}),
    });
  }

  return sortDataPlansByAmount(normalized);
}

function normalizeLiveBillProviders(payload: unknown): CatalogBillProvider[] {
  const root = payload as { data?: unknown } | null | undefined;
  const data = root?.data;
  const rawList: unknown[] = Array.isArray(data)
    ? data
    : Array.isArray((data as RawRecord | undefined)?.billsPaymentProviders)
      ? ((data as RawRecord).billsPaymentProviders as unknown[])
      : Array.isArray((data as RawRecord | undefined)?.providers)
        ? ((data as RawRecord).providers as unknown[])
        : [];

  const normalized: CatalogBillProvider[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const row = item as RawRecord;
    const code = String(row.code ?? row.serviceId ?? row.id ?? "").trim();
    const name = String(row.name ?? row.providerName ?? "").trim();
    if (!code || !name) continue;
    normalized.push({ code, name });
  }

  return sortBillProvidersAlphabetically(normalized);
}

function normalizeLiveBanks(payload: unknown): CatalogBank[] {
  const root = payload as { data?: unknown } | null | undefined;
  const rawList = Array.isArray(root?.data) ? root.data : [];

  const normalized: CatalogBank[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const row = item as RawRecord;
    const bank_name = String(row.bank_name ?? row.bankName ?? row.name ?? "").trim();
    const bank_code = String(row.bank_code ?? row.bankCode ?? row.code ?? "").trim();
    if (!bank_name || !bank_code) continue;
    normalized.push({ bank_name, bank_code });
  }

  return sortBanksAlphabetically(normalized);
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get("type") ?? "electricity";
  const serviceId = req.nextUrl.searchParams.get("serviceId");
  const { hasSecretKey } = isNovacConfigured();

  if (type === "dataplans") {
    if (!serviceId) {
      return NextResponse.json(
        { error: "Missing serviceId query parameter" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (hasSecretKey) {
      try {
        const res = await novac.getDataPlans(serviceId);
        const plans = normalizeLiveDataPlans(res);
        if (plans.length > 0) {
          return NextResponse.json(
            { source: "novac_live", fetchedAt: Date.now(), data: plans },
            { headers: NO_STORE_HEADERS },
          );
        }
      } catch {
        // Fall through to network-specific Nigerian data catalog
      }
    }
    return NextResponse.json(
      {
        source: "sandbox_catalog",
        fetchedAt: Date.now(),
        data: sortDataPlansByAmount(getFallbackDataPlansForService(serviceId)),
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  if (type === "banks") {
    if (hasSecretKey) {
      try {
        const res = await novac.getPayoutBanks("NG");
        const banks = normalizeLiveBanks(res);
        if (banks.length > 0) {
          return NextResponse.json(
            { source: "novac_live", fetchedAt: Date.now(), data: banks },
            { headers: NO_STORE_HEADERS },
          );
        }
      } catch {
        // Fall through to complete Nigerian banks catalog
      }
    }
    return NextResponse.json(
      {
        source: "sandbox_catalog",
        fetchedAt: Date.now(),
        data: NIGERIAN_BANKS,
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  if (type === "electricity" || type === "data") {
    if (hasSecretKey) {
      try {
        const res = await novac.getBillProviders(type);
        const providers = normalizeLiveBillProviders(res);
        if (providers.length > 0) {
          return NextResponse.json(
            { source: "novac_live", fetchedAt: Date.now(), data: providers },
            { headers: NO_STORE_HEADERS },
          );
        }
      } catch {
        // Fall through to full Nigerian providers catalog
      }
    }
    return NextResponse.json(
      {
        source: "sandbox_catalog",
        fetchedAt: Date.now(),
        data:
          type === "electricity"
            ? NIGERIAN_ELECTRICITY_PROVIDERS
            : NIGERIAN_DATA_PROVIDERS,
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { error: "Unsupported provider type" },
    { status: 400, headers: NO_STORE_HEADERS },
  );
}
