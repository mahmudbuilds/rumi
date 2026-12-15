import { NextRequest, NextResponse } from "next/server";
import { isNovacConfigured, novac } from "@/lib/novac";
import {
  NIGERIAN_BANKS,
  NIGERIAN_DATA_PROVIDERS,
  NIGERIAN_ELECTRICITY_PROVIDERS,
  getFallbackDataPlansForService,
  sortBanksAlphabetically,
  sortBillProvidersAlphabetically,
  sortDataPlansByAmount,
} from "@/lib/nigeria-catalog";

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get("type") ?? "electricity";
  const serviceId = req.nextUrl.searchParams.get("serviceId");
  const { configured } = isNovacConfigured();

  if (type === "dataplans") {
    if (!serviceId) {
      return NextResponse.json(
        { error: "Missing serviceId query parameter" },
        { status: 400 },
      );
    }
    if (configured) {
      try {
        const res = await novac.getDataPlans(serviceId);
        const plans = sortDataPlansByAmount(res.data?.dataPlans ?? []);
        if (plans.length > 0) {
          return NextResponse.json({ source: "novac_live", data: plans });
        }
      } catch {
        // Fall through to network-specific Nigerian data catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data: sortDataPlansByAmount(getFallbackDataPlansForService(serviceId)),
    });
  }

  if (type === "banks") {
    if (configured) {
      try {
        const res = await novac.getPayoutBanks("NG");
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          return NextResponse.json({
            source: "novac_live",
            data: sortBanksAlphabetically(res.data),
          });
        }
      } catch {
        // Fall through to complete Nigerian banks catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data: NIGERIAN_BANKS,
    });
  }

  if (type === "electricity" || type === "data") {
    if (configured) {
      try {
        const res = await novac.getBillProviders(type);
        const providers = sortBillProvidersAlphabetically(
          res.data?.billsPaymentProviders ?? [],
        );
        if (providers.length > 0) {
          return NextResponse.json({ source: "novac_live", data: providers });
        }
      } catch {
        // Fall through to full Nigerian providers catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data:
        type === "electricity"
          ? NIGERIAN_ELECTRICITY_PROVIDERS
          : NIGERIAN_DATA_PROVIDERS,
    });
  }

  return NextResponse.json({ error: "Unsupported provider type" }, { status: 400 });
}
