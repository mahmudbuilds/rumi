export interface CatalogBank {
  bank_name: string;
  bank_code: string;
}

export interface CatalogBillProvider {
  name: string;
  code: string;
  region?: string;
}

export interface CatalogDataPlan {
  amount: number;
  databundle: string;
  productId: string;
  validity?: string;
}

/**
 * Comprehensive directory of CBN-licensed Nigerian commercial banks,
 * non-interest banks, merchant banks, payment service banks (PSBs),
 * and major microfinance/digital banks with standard NIBSS bank codes.
 */
const RAW_NIGERIAN_BANKS: CatalogBank[] = [
  { bank_name: "9Payment Service Bank (9PSB)", bank_code: "120001" },
  { bank_name: "Abbey Mortgage Bank", bank_code: "070010" },
  { bank_name: "Above Only Microfinance Bank", bank_code: "090260" },
  { bank_name: "Access Bank", bank_code: "000014" },
  { bank_name: "Access Bank (Diamond)", bank_code: "000005" },
  { bank_name: "ALAT by WEMA", bank_code: "035A" },
  { bank_name: "Alternative Bank (The Alternative Bank)", bank_code: "000304" },
  { bank_name: "Amju Unique Microfinance Bank", bank_code: "090180" },
  { bank_name: "Bowen Microfinance Bank", bank_code: "090148" },
  { bank_name: "Carbon", bank_code: "100026" },
  { bank_name: "CEMCS Microfinance Bank", bank_code: "090154" },
  { bank_name: "Citibank Nigeria", bank_code: "000009" },
  { bank_name: "Coronation Merchant Bank", bank_code: "060001" },
  { bank_name: "Dot Microfinance Bank", bank_code: "090470" },
  { bank_name: "Ecobank Nigeria", bank_code: "000010" },
  { bank_name: "Ekondo Microfinance Bank", bank_code: "090097" },
  { bank_name: "Eyowo", bank_code: "090328" },
  { bank_name: "FairMoney Microfinance Bank", bank_code: "090551" },
  { bank_name: "FBNQuest Merchant Bank", bank_code: "060002" },
  { bank_name: "Fidelity Bank", bank_code: "000007" },
  { bank_name: "Firmus Microfinance Bank", bank_code: "090366" },
  { bank_name: "First Bank of Nigeria", bank_code: "000016" },
  { bank_name: "First City Monument Bank (FCMB)", bank_code: "000003" },
  { bank_name: "FSDH Merchant Bank", bank_code: "400001" },
  { bank_name: "Globus Bank", bank_code: "000027" },
  { bank_name: "GoMoney", bank_code: "100022" },
  { bank_name: "Greenwich Merchant Bank", bank_code: "060004" },
  { bank_name: "Guaranty Trust Bank (GTBank)", bank_code: "000013" },
  { bank_name: "Hackman Microfinance Bank", bank_code: "090147" },
  { bank_name: "Hasal Microfinance Bank", bank_code: "090121" },
  { bank_name: "HopePSB", bank_code: "120002" },
  { bank_name: "Ibile Microfinance Bank", bank_code: "090118" },
  { bank_name: "Infinity Microfinance Bank", bank_code: "090157" },
  { bank_name: "Jaiz Bank", bank_code: "000006" },
  { bank_name: "Kadpoly Microfinance Bank", bank_code: "090320" },
  { bank_name: "Keystone Bank", bank_code: "000002" },
  { bank_name: "Kredi Money Microfinance Bank", bank_code: "090380" },
  { bank_name: "Kuda Microfinance Bank", bank_code: "090267" },
  { bank_name: "Lagos Building Investment Company", bank_code: "070012" },
  { bank_name: "Links Microfinance Bank", bank_code: "090435" },
  { bank_name: "Living Trust Mortgage Bank", bank_code: "070007" },
  { bank_name: "Lotus Bank", bank_code: "000029" },
  { bank_name: "Mayfair Microfinance Bank", bank_code: "090321" },
  { bank_name: "Mintyn (Mint-Finex MFB)", bank_code: "090281" },
  { bank_name: "MoMo PSB (MTN MoMo)", bank_code: "120003" },
  { bank_name: "Moniepoint Microfinance Bank", bank_code: "090405" },
  { bank_name: "Nomba (Kudi)", bank_code: "090645" },
  { bank_name: "Nova Commercial Bank", bank_code: "060003" },
  { bank_name: "OPay Digital Services (OPay)", bank_code: "100004" },
  { bank_name: "Optimus Bank", bank_code: "000036" },
  { bank_name: "Paga", bank_code: "100002" },
  { bank_name: "PalmPay", bank_code: "100033" },
  { bank_name: "Parallex Bank", bank_code: "000030" },
  { bank_name: "Parkway - ReadyCash", bank_code: "100003" },
  { bank_name: "Paystack-Titan", bank_code: "100039" },
  { bank_name: "Peace Microfinance Bank", bank_code: "090402" },
  { bank_name: "Petra Microfinance Bank", bank_code: "090165" },
  { bank_name: "Platinum Mortgage Bank", bank_code: "070013" },
  { bank_name: "Polaris Bank", bank_code: "000008" },
  { bank_name: "PremiumTrust Bank", bank_code: "000031" },
  { bank_name: "Providus Bank", bank_code: "000023" },
  { bank_name: "QuickFund Microfinance Bank", bank_code: "090261" },
  { bank_name: "Rand Merchant Bank", bank_code: "000024" },
  { bank_name: "Rephidim Microfinance Bank", bank_code: "090322" },
  { bank_name: "Rubies Microfinance Bank", bank_code: "090175" },
  { bank_name: "SafeHaven Microfinance Bank", bank_code: "090286" },
  { bank_name: "Signature Bank", bank_code: "000034" },
  { bank_name: "SmartCash PSB (Airtel)", bank_code: "120004" },
  { bank_name: "Sparkle Microfinance Bank", bank_code: "090325" },
  { bank_name: "Stanbic IBTC Bank", bank_code: "000012" },
  { bank_name: "Standard Chartered Bank", bank_code: "000021" },
  { bank_name: "Sterling Bank", bank_code: "000001" },
  { bank_name: "SunTrust Bank", bank_code: "000022" },
  { bank_name: "TAJBank", bank_code: "000026" },
  { bank_name: "Tangerine Money", bank_code: "090426" },
  { bank_name: "TCF Microfinance Bank", bank_code: "090115" },
  { bank_name: "Titan Trust Bank", bank_code: "000025" },
  { bank_name: "Union Bank of Nigeria", bank_code: "000018" },
  { bank_name: "United Bank for Africa (UBA)", bank_code: "000004" },
  { bank_name: "Unity Bank", bank_code: "000011" },
  { bank_name: "VFD Microfinance Bank", bank_code: "090110" },
  { bank_name: "Wema Bank", bank_code: "000017" },
  { bank_name: "Zenith Bank", bank_code: "000015" },
];

export function sortBanksAlphabetically(banks: CatalogBank[]): CatalogBank[] {
  const seen = new Set<string>();
  const unique: CatalogBank[] = [];

  for (const bank of banks) {
    const name = bank.bank_name?.trim();
    const code = bank.bank_code?.trim();
    if (!name || !code) continue;
    const dedupeKey = `${code}::${name.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    unique.push({ bank_name: name, bank_code: code });
  }

  return unique.sort((a, b) =>
    a.bank_name.localeCompare(b.bank_name, "en", { sensitivity: "base" }),
  );
}

export const NIGERIAN_BANKS: CatalogBank[] =
  sortBanksAlphabetically(RAW_NIGERIAN_BANKS);

/** All 12 Nigerian Electricity Distribution Companies (Discos), sorted A–Z. */
export const NIGERIAN_ELECTRICITY_PROVIDERS: CatalogBillProvider[] = [
  { name: "Aba Power (APLE)", code: "APLE-ELECTRIC", region: "Abia" },
  {
    name: "Abuja Electric (AEDC)",
    code: "AEDC-PREPAID",
    region: "FCT, Kogi, Nasarawa, Niger",
  },
  {
    name: "Benin Electric (BEDC)",
    code: "BEDC-PREPAID",
    region: "Edo, Delta, Ondo, Ekiti",
  },
  {
    name: "Eko Electric (EKEDC)",
    code: "EKEDC-PREPAID",
    region: "Lagos (Island, VI, Lekki, Surulere)",
  },
  {
    name: "Enugu Electric (EEDC)",
    code: "EEDC-PREPAID",
    region: "Enugu, Anambra, Imo, Abia, Ebonyi",
  },
  {
    name: "Ibadan Electric (IBEDC)",
    code: "IBEDC-PREPAID",
    region: "Oyo, Ogun, Osun, Kwara",
  },
  {
    name: "Ikeja Electric (IKEDC)",
    code: "IKEDC-PREPAID",
    region: "Lagos (Mainland, Ikeja, Yaba, Ikorodu)",
  },
  {
    name: "Jos Electric (JED)",
    code: "JED-PREPAID",
    region: "Plateau, Bauchi, Benue, Gombe",
  },
  {
    name: "Kaduna Electric (KAEDCO)",
    code: "KAEDCO-PREPAID",
    region: "Kaduna, Kebbi, Sokoto, Zamfara",
  },
  {
    name: "Kano Electric (KEDCO)",
    code: "KEDCO-PREPAID",
    region: "Kano, Katsina, Jigawa",
  },
  {
    name: "Port Harcourt Electric (PHED)",
    code: "PHED-PREPAID",
    region: "Rivers, Bayelsa, Cross River, Akwa Ibom",
  },
  {
    name: "Yola Electric (YEDC)",
    code: "YEDC-PREPAID",
    region: "Adamawa, Borno, Taraba, Yobe",
  },
].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

export const NIGERIAN_DATA_PROVIDERS: CatalogBillProvider[] = [
  { name: "9mobile Data", code: "D02D" },
  { name: "Airtel Data", code: "D01D" },
  { name: "Glo Data", code: "D03D" },
  { name: "MTN Data", code: "D04D" },
  { name: "Smile Broadband", code: "SMILE-DATA" },
  { name: "Spectranet Wi-Fi", code: "SPECTRANET-DATA" },
].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

export const NIGERIAN_DATA_PLANS_BY_PROVIDER: Record<string, CatalogDataPlan[]> = {
  D04D: [
    { amount: 1000, databundle: "1.5GB Weekly Plan", productId: "MTN-1.5GB-7D", validity: "7 Days" },
    { amount: 2500, databundle: "6GB Monthly Plan", productId: "MTN-6GB-30D", validity: "30 Days" },
    { amount: 5000, databundle: "15GB Monthly Plan", productId: "MTN-15GB-30D", validity: "30 Days" },
    { amount: 8000, databundle: "25GB Shared Plan", productId: "MTN-25GB-30D", validity: "30 Days" },
    { amount: 11000, databundle: "40GB Shared MiFi Plan", productId: "MTN-40GB-30D", validity: "30 Days" },
    { amount: 18000, databundle: "75GB Flatmate Bundle", productId: "MTN-75GB-30D", validity: "30 Days" },
    { amount: 25000, databundle: "120GB Broadband Router", productId: "MTN-120GB-30D", validity: "30 Days" },
    { amount: 35000, databundle: "200GB Heavy Router Plan", productId: "MTN-200GB-30D", validity: "30 Days" },
  ],
  D01D: [
    { amount: 1000, databundle: "2GB Weekly Plan", productId: "AIRTEL-2GB-7D", validity: "7 Days" },
    { amount: 2500, databundle: "6GB Monthly Plan", productId: "AIRTEL-6GB-30D", validity: "30 Days" },
    { amount: 5000, databundle: "18GB Monthly Plan", productId: "AIRTEL-18GB-30D", validity: "30 Days" },
    { amount: 10000, databundle: "40GB SmartRouter Plan", productId: "AIRTEL-40GB-30D", validity: "30 Days" },
    { amount: 15000, databundle: "75GB Shared MiFi Bundle", productId: "AIRTEL-75GB-30D", validity: "30 Days" },
    { amount: 22000, databundle: "120GB Flat Broadband", productId: "AIRTEL-120GB-30D", validity: "30 Days" },
    { amount: 30000, databundle: "Unlimited 5G Router (20Mbps)", productId: "AIRTEL-UNL-30D", validity: "30 Days" },
  ],
  D03D: [
    { amount: 1000, databundle: "2.9GB Monthly Plan", productId: "GLO-2.9GB-30D", validity: "30 Days" },
    { amount: 2500, databundle: "10.8GB Monthly Plan", productId: "GLO-10.8GB-30D", validity: "30 Days" },
    { amount: 5000, databundle: "24GB Shared Plan", productId: "GLO-24GB-30D", validity: "30 Days" },
    { amount: 10000, databundle: "50GB Router Bundle", productId: "GLO-50GB-30D", validity: "30 Days" },
    { amount: 15000, databundle: "93GB Flatmate Mega", productId: "GLO-93GB-30D", validity: "30 Days" },
    { amount: 20000, databundle: "138GB Super Router", productId: "GLO-138GB-30D", validity: "30 Days" },
  ],
  D02D: [
    { amount: 1000, databundle: "2GB Weekly Plan", productId: "9MOBILE-2GB-7D", validity: "7 Days" },
    { amount: 2500, databundle: "6.5GB Monthly Plan", productId: "9MOBILE-6.5GB-30D", validity: "30 Days" },
    { amount: 5000, databundle: "15GB Monthly Plan", productId: "9MOBILE-15GB-30D", validity: "30 Days" },
    { amount: 10000, databundle: "40GB Shared MiFi Plan", productId: "9MOBILE-40GB-30D", validity: "30 Days" },
    { amount: 15000, databundle: "75GB Broadband Plan", productId: "9MOBILE-75GB-30D", validity: "30 Days" },
  ],
  "SMILE-DATA": [
    { amount: 5000, databundle: "15GB SmileLite", productId: "SMILE-15GB-30D", validity: "30 Days" },
    { amount: 10000, databundle: "35GB SmileValue", productId: "SMILE-35GB-30D", validity: "30 Days" },
    { amount: 18000, databundle: "Smile UnlimitedLite", productId: "SMILE-UNL-LITE", validity: "30 Days" },
    { amount: 28000, databundle: "Smile UnlimitedEssential", productId: "SMILE-UNL-ESS", validity: "30 Days" },
  ],
  "SPECTRANET-DATA": [
    { amount: 7500, databundle: "30GB Unified Value", productId: "SPEC-30GB-30D", validity: "30 Days" },
    { amount: 12000, databundle: "60GB Flatmate Value", productId: "SPEC-60GB-30D", validity: "30 Days" },
    { amount: 19500, databundle: "Unlimited Gold", productId: "SPEC-UNL-GOLD", validity: "30 Days" },
    { amount: 27000, databundle: "Unlimited Platinum", productId: "SPEC-UNL-PLAT", validity: "30 Days" },
  ],
};

export function getFallbackDataPlansForService(serviceId: string): CatalogDataPlan[] {
  const normalized = serviceId.trim().toUpperCase();
  if (NIGERIAN_DATA_PLANS_BY_PROVIDER[normalized]) {
    return NIGERIAN_DATA_PLANS_BY_PROVIDER[normalized];
  }
  if (normalized.includes("AIRTEL")) return NIGERIAN_DATA_PLANS_BY_PROVIDER.D01D;
  if (normalized.includes("GLO")) return NIGERIAN_DATA_PLANS_BY_PROVIDER.D03D;
  if (normalized.includes("9MOBILE") || normalized.includes("ETISALAT")) {
    return NIGERIAN_DATA_PLANS_BY_PROVIDER.D02D;
  }
  if (normalized.includes("SMILE")) return NIGERIAN_DATA_PLANS_BY_PROVIDER["SMILE-DATA"];
  if (normalized.includes("SPECTRANET")) {
    return NIGERIAN_DATA_PLANS_BY_PROVIDER["SPECTRANET-DATA"];
  }
  return NIGERIAN_DATA_PLANS_BY_PROVIDER.D04D;
}

export function sortDataPlansByAmount(plans: CatalogDataPlan[]): CatalogDataPlan[] {
  return [...plans]
    .map((plan) => ({
      ...plan,
      amount: Number(plan.amount) || 0,
      databundle: plan.databundle?.trim() || "Data Bundle",
    }))
    .filter((plan) => plan.amount > 0 && Boolean(plan.productId))
    .sort((a, b) => a.amount - b.amount);
}

export function sortBillProvidersAlphabetically(
  providers: CatalogBillProvider[],
): CatalogBillProvider[] {
  return [...providers]
    .filter((p) => Boolean(p.name?.trim()) && Boolean(p.code?.trim()))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}
