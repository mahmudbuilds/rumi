import { NextRequest, NextResponse } from "next/server";
import { isNovacConfigured, novac } from "@/lib/novac";

const FALLBACK_ELECTRICITY = [
  { name: "IBEDC Prepaid (Ibadan / Ile-Ife)", code: "IBEDC-PREPAID" },
  { name: "EKEDC Prepaid (Eko Electric)", code: "EKEDC-PREPAID" },
  { name: "IKEDC Prepaid (Ikeja Electric)", code: "IKEDC-PREPAID" },
  { name: "AEDC Prepaid (Abuja Electric)", code: "AEDC-PREPAID" },
  { name: "EEDC Prepaid (Enugu Electric)", code: "EEDC-PREPAID" },
];

const FALLBACK_DATA_PROVIDERS = [
  { name: "MTN Data", code: "D04D" },
  { name: "Airtel Data", code: "D01D" },
  { name: "Glo Data", code: "D03D" },
  { name: "9mobile Data", code: "D02D" },
];

const FALLBACK_DATA_PLANS = [
  { amount: 3500, databundle: "10GB Monthly Plan", productId: "DATA-10GB-30D", validity: "30 Days" },
  { amount: 6000, databundle: "20GB Router Plan", productId: "DATA-20GB-30D", validity: "30 Days" },
  { amount: 10000, databundle: "40GB Hostel MiFi Plan", productId: "DATA-40GB-30D", validity: "30 Days" },
  { amount: 16000, databundle: "75GB Shared Flat Plan", productId: "DATA-75GB-30D", validity: "30 Days" },
];

const FALLBACK_BANKS = [
  { bank_name: "Guaranty Trust Bank", bank_code: "000013" },
  { bank_name: "Access Bank", bank_code: "000014" },
  { bank_name: "Zenith Bank", bank_code: "000015" },
  { bank_name: "First Bank of Nigeria", bank_code: "000016" },
  { bank_name: "United Bank for Africa (UBA)", bank_code: "000004" },
  { bank_name: "OPay Digital Services", bank_code: "100004" },
  { bank_name: "PalmPay", bank_code: "100033" },
  { bank_name: "Kuda Microfinance Bank", bank_code: "090267" },
  { bank_name: "Wema Bank", bank_code: "000017" },
];

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get("type") ?? "electricity";
  const serviceId = request.nextUrl.searchParams.get("serviceId") ?? "";
  const { configured } = isNovacConfigured();

  try {
    if (type === "electricity" || type === "data") {
      if (configured) {
        const res = await novac.getBillProviders(type);
        const list = res.data?.billsPaymentProviders ?? [];
        if (list.length > 0) {
          return NextResponse.json({ source: "novac_live", providers: list });
        }
      }
      return NextResponse.json({
        source: "fallback",
        providers: type === "electricity" ? FALLBACK_ELECTRICITY : FALLBACK_DATA_PROVIDERS,
      });
    }

    if (type === "dataplans") {
      if (configured && serviceId) {
        const res = await novac.getDataPlans(serviceId);
        const plans = res.data?.dataPlans ?? [];
        if (plans.length > 0) {
          return NextResponse.json({ source: "novac_live", plans });
        }
      }
      return NextResponse.json({ source: "fallback", plans: FALLBACK_DATA_PLANS });
    }

    if (type === "banks") {
      if (configured) {
        const res = await novac.getPayoutBanks("NG");
        if (Array.isArray(res.data) && res.data.length > 0) {
          return NextResponse.json({ source: "novac_live", banks: res.data });
        }
      }
      return NextResponse.json({ source: "fallback", banks: FALLBACK_BANKS });
    }

    return NextResponse.json({ error: "Unsupported provider type" }, { status: 400 });
  } catch {
    if (type === "electricity") {
      return NextResponse.json({ source: "fallback", providers: FALLBACK_ELECTRICITY });
    }
    if (type === "data") {
      return NextResponse.json({ source: "fallback", providers: FALLBACK_DATA_PROVIDERS });
    }
    if (type === "dataplans") {
      return NextResponse.json({ source: "fallback", plans: FALLBACK_DATA_PLANS });
    }
    return NextResponse.json({ source: "fallback", banks: FALLBACK_BANKS });
  }
}
