import { NextRequest, NextResponse } from "next/server";
import { isNovacConfigured, novac } from "@/lib/novac";

const FALLBACK_ELECTRICITY = [
  { name: "IBEDC Prepaid (Ibadan / Ile-Ife / OAU)", code: "IBEDC-PREPAID" },
  { name: "EKEDC Prepaid (Eko Electric)", code: "EKEDC-PREPAID" },
  { name: "IKEDC Prepaid (Ikeja Electric)", code: "IKEDC-PREPAID" },
  { name: "AEDC Prepaid (Abuja Electric)", code: "AEDC-PREPAID" },
  { name: "BEDC Prepaid (Benin Electric)", code: "BEDC-PREPAID" },
];

const FALLBACK_DATA_PROVIDERS = [
  { name: "MTN Data", code: "D04D" },
  { name: "Airtel Data", code: "D01D" },
  { name: "Glo Data", code: "D03D" },
  { name: "9mobile Data", code: "D02D" },
];

const FALLBACK_DATA_PLANS = [
  { amount: 2500, databundle: "6GB Monthly Hostel Plan", productId: "MTN-6GB-30D", validity: "30 Days" },
  { amount: 5000, databundle: "15GB Router Plan", productId: "MTN-15GB-30D", validity: "30 Days" },
  { amount: 10000, databundle: "40GB Shared MiFi Plan", productId: "MTN-40GB-30D", validity: "30 Days" },
  { amount: 15000, databundle: "75GB Flatmate Bundle", productId: "MTN-75GB-30D", validity: "30 Days" },
];

const FALLBACK_BANKS = [
  { bank_name: "Guaranty Trust Bank (GTBank)", bank_code: "000013" },
  { bank_name: "Access Bank", bank_code: "000014" },
  { bank_name: "Zenith Bank", bank_code: "000015" },
  { bank_name: "United Bank for Africa (UBA)", bank_code: "000004" },
  { bank_name: "First Bank of Nigeria", bank_code: "000016" },
  { bank_name: "Kuda Microfinance Bank", bank_code: "090267" },
  { bank_name: "OPay Digital Services", bank_code: "100004" },
  { bank_name: "PalmPay", bank_code: "100033" },
  { bank_name: "Moniepoint MFB", bank_code: "090405" },
  { bank_name: "Wema Bank", bank_code: "000017" },
];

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
        const plans = res.data?.dataPlans ?? [];
        if (plans.length > 0) {
          return NextResponse.json({ source: "novac_live", data: plans });
        }
      } catch {
        // Fall through to sandbox catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data: FALLBACK_DATA_PLANS,
    });
  }

  if (type === "banks") {
    if (configured) {
      try {
        const res = await novac.getPayoutBanks("NG");
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          return NextResponse.json({ source: "novac_live", data: res.data });
        }
      } catch {
        // Fall through to Nigerian banks catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data: FALLBACK_BANKS,
    });
  }

  if (type === "electricity" || type === "data") {
    if (configured) {
      try {
        const res = await novac.getBillProviders(type);
        const providers = res.data?.billsPaymentProviders ?? [];
        if (providers.length > 0) {
          return NextResponse.json({ source: "novac_live", data: providers });
        }
      } catch {
        // Fall through to curated OAU provider catalog
      }
    }
    return NextResponse.json({
      source: "sandbox_catalog",
      data: type === "electricity" ? FALLBACK_ELECTRICITY : FALLBACK_DATA_PROVIDERS,
    });
  }

  return NextResponse.json({ error: "Unsupported provider type" }, { status: 400 });
}
