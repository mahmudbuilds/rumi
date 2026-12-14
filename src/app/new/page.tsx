"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bank,
  CheckCircle,
  Lightning,
  Plus,
  SpinnerGap,
  Trash,
  WarningCircle,
  WifiHigh,
} from "@phosphor-icons/react";
import { formatNgn } from "@/lib/format";

type PotCategory = "electricity" | "data" | "payout";

interface BillProvider {
  name: string;
  code: string;
}

interface DataPlan {
  amount: number;
  databundle: string;
  productId: string;
  validity?: string;
}

interface BankItem {
  bank_name: string;
  bank_code: string;
}

interface RoommateInput {
  id: string;
  name: string;
  email: string;
  phone: string;
  customAmount: number;
}

const OAU_AREAS = [
  "Mayfair, Ile-Ife",
  "Asherifa Estate",
  "Damico, Ile-Ife",
  "Moremi Hall, OAU",
  "Awolowo Hall, OAU",
  "Fajuyi Hall, OAU",
  "Maintenance, Ile-Ife",
];

export default function CreatePotPage() {
  const router = useRouter();
  const [category, setCategory] = useState<PotCategory>("electricity");

  // Basic Pot Info
  const [title, setTitle] = useState("Mayfair Flat 2A — Prepaid Light");
  const [hostelOrArea, setHostelOrArea] = useState("Mayfair, Ile-Ife");
  const [targetAmount, setTargetAmount] = useState<number>(12000);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

  // Electricity state
  const [elecProviders, setElecProviders] = useState<BillProvider[]>([]);
  const [elecServiceId, setElecServiceId] = useState("IBEDC-PREPAID");
  const [meterNumber, setMeterNumber] = useState("45081927364");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [meterLookupLoading, setMeterLookupLoading] = useState(false);
  const [meterLookupError, setMeterLookupError] = useState<string | null>(null);
  const [validatedMeter, setValidatedMeter] = useState<{
    name: string;
    address: string;
    meterNumber: string;
    minimumAmount: number;
    source: string;
  } | null>(null);

  // Data state
  const [dataProviders, setDataProviders] = useState<BillProvider[]>([]);
  const [dataServiceId, setDataServiceId] = useState("D04D");
  const [dataPlans, setDataPlans] = useState<DataPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [routerPhone, setRouterPhone] = useState("08067890123");

  // Payout state
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [bankCode, setBankCode] = useState("000013");
  const [accountNumber, setAccountNumber] = useState("");
  const [narration, setNarration] = useState("Hostel cooking gas & utilities");
  const [bankVerifyLoading, setBankVerifyLoading] = useState(false);
  const [bankVerifyError, setBankVerifyError] = useState<string | null>(null);
  const [verifiedAccountName, setVerifiedAccountName] = useState<string | null>(
    null,
  );
  const [bankVerifySource, setBankVerifySource] = useState<string>("");

  // Roommates state
  const [roommates, setRoommates] = useState<RoommateInput[]>([
    {
      id: "rm-1",
      name: "Tunde Adeyemi",
      email: "tunde.adeyemi@student.oauife.edu.ng",
      phone: "08031234567",
      customAmount: 4000,
    },
    {
      id: "rm-2",
      name: "Chidinma Okafor",
      email: "chidinma.okafor@student.oauife.edu.ng",
      phone: "08142345678",
      customAmount: 4000,
    },
    {
      id: "rm-3",
      name: "Seyi Ogunleye",
      email: "seyi.ogunleye@student.oauife.edu.ng",
      phone: "09053456789",
      customAmount: 4000,
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Fetch Electricity & Data & Bank providers on mount
  useEffect(() => {
    fetch("/api/novac/providers?type=electricity")
      .then((r) => r.json())
      .then((res: { data?: BillProvider[] }) => {
        if (res.data?.length) {
          setElecProviders(res.data);
          setElecServiceId(res.data[0].code);
        }
      })
      .catch(() => {});

    fetch("/api/novac/providers?type=data")
      .then((r) => r.json())
      .then((res: { data?: BillProvider[] }) => {
        if (res.data?.length) {
          setDataProviders(res.data);
          setDataServiceId(res.data[0].code);
        }
      })
      .catch(() => {});

    fetch("/api/novac/providers?type=banks")
      .then((r) => r.json())
      .then((res: { data?: BankItem[] }) => {
        if (res.data?.length) {
          setBanks(res.data);
          setBankCode(res.data[0].bank_code);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch data plans when data provider changes
  useEffect(() => {
    if (!dataServiceId) return;
    fetch(`/api/novac/providers?type=dataplans&serviceId=${encodeURIComponent(dataServiceId)}`)
      .then((r) => r.json())
      .then((res: { data?: DataPlan[] }) => {
        if (res.data?.length) {
          setDataPlans(res.data);
          setSelectedPlanId(res.data[0].productId);
          if (category === "data") {
            setTargetAmount(res.data[0].amount);
          }
        }
      })
      .catch(() => {});
  }, [dataServiceId, category]);

  const computedShares = useMemo(() => {
    const count = roommates.length || 1;
    if (splitMode === "equal") {
      const base = Math.floor(targetAmount / count);
      const remainder = targetAmount - base * count;
      return roommates.map((rm, idx) => ({
        ...rm,
        share: idx === 0 ? base + remainder : base,
      }));
    }
    return roommates.map((rm) => ({
      ...rm,
      share: Math.max(0, Math.round(Number(rm.customAmount) || 0)),
    }));
  }, [roommates, targetAmount, splitMode]);

  const totalAssigned = useMemo(
    () => computedShares.reduce((sum, item) => sum + item.share, 0),
    [computedShares],
  );

  const handleCategorySwitch = (next: PotCategory) => {
    setCategory(next);
    setSubmitError(null);
    if (next === "electricity") {
      setTitle("Mayfair Flat 2A — Prepaid Light");
      setTargetAmount(12000);
    } else if (next === "data") {
      setTitle("Moremi Room 214 — Shared MiFi Data");
      const firstPlan = dataPlans[0];
      setTargetAmount(firstPlan?.amount ?? 10000);
    } else {
      setTitle("Asherifa Block C — Cooking Gas & Water");
      setTargetAmount(15000);
    }
  };

  const handleValidateMeter = async () => {
    setMeterLookupLoading(true);
    setMeterLookupError(null);
    try {
      const providerName =
        elecProviders.find((p) => p.code === elecServiceId)?.name ??
        elecServiceId;
      const res = await fetch("/api/novac/validate-meter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: elecServiceId,
          meterNumber,
          providerName,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        source?: string;
        detail?: {
          name: string;
          address: string;
          meterNumber: string;
          minimumAmount: number;
        };
      };
      if (!res.ok || !json.detail) {
        throw new Error(json.error || "Could not validate meter number.");
      }
      setValidatedMeter({
        ...json.detail,
        source: json.source ?? "novac_live",
      });
    } catch (err) {
      setValidatedMeter(null);
      setMeterLookupError(
        err instanceof Error ? err.message : "Meter validation failed.",
      );
    } finally {
      setMeterLookupLoading(false);
    }
  };

  const handleVerifyBank = async () => {
    setBankVerifyLoading(true);
    setBankVerifyError(null);
    try {
      const bankName =
        banks.find((b) => b.bank_code === bankCode)?.bank_name ?? bankCode;
      const res = await fetch("/api/novac/verify-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          accountNumber,
          bankName,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        accountName?: string;
        source?: string;
      };
      if (!res.ok || !json.accountName) {
        throw new Error(json.error || "Account verification failed.");
      }
      setVerifiedAccountName(json.accountName);
      setBankVerifySource(json.source ?? "novac_live");
    } catch (err) {
      setVerifiedAccountName(null);
      setBankVerifyError(
        err instanceof Error ? err.message : "Bank account lookup failed.",
      );
    } finally {
      setBankVerifyLoading(false);
    }
  };

  const addRoommate = () => {
    const nextIdx = roommates.length + 1;
    setRoommates((prev) => [
      ...prev,
      {
        id: `rm-${Date.now()}`,
        name: `Roommate ${nextIdx}`,
        email: `roommate${nextIdx}@student.oauife.edu.ng`,
        phone: "",
        customAmount: 2000,
      },
    ]);
  };

  const removeRoommate = (id: string) => {
    if (roommates.length <= 1) return;
    setRoommates((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRoommate = (
    id: string,
    field: keyof RoommateInput,
    value: string | number,
  ) => {
    setRoommates((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (splitMode === "custom" && totalAssigned !== targetAmount) {
      setSubmitError(
        `Custom shares total ${formatNgn(totalAssigned)}, which must match the pot target (${formatNgn(targetAmount)}).`,
      );
      return;
    }

    if (category === "electricity" && !validatedMeter) {
      setSubmitError(
        "Validate the prepaid meter number first so roommates see the real meter owner before paying.",
      );
      return;
    }

    if (category === "payout" && !verifiedAccountName) {
      setSubmitError(
        "Verify the recipient bank account via Novac first before creating a payout pot.",
      );
      return;
    }

    const creator = computedShares[0];
    if (!creator?.name.trim() || !creator?.email.trim()) {
      setSubmitError("Enter at least the first roommate's name and email.");
      return;
    }

    setSubmitting(true);
    try {
      const elecProviderName =
        elecProviders.find((p) => p.code === elecServiceId)?.name ??
        "IBEDC Prepaid";
      const dataProviderName =
        dataProviders.find((p) => p.code === dataServiceId)?.name ?? "MTN Data";
      const chosenPlan =
        dataPlans.find((p) => p.productId === selectedPlanId) ?? dataPlans[0];
      const bankName =
        banks.find((b) => b.bank_code === bankCode)?.bank_name ?? "Bank";

      const res = await fetch("/api/pots/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          hostelOrArea,
          category,
          creatorName: creator.name,
          creatorEmail: creator.email,
          targetAmount,
          splitMode,
          electricityDetails:
            category === "electricity" && validatedMeter
              ? {
                  serviceId: elecServiceId,
                  providerName: elecProviderName,
                  meterNumber: validatedMeter.meterNumber,
                  meterType,
                  customerName: validatedMeter.name,
                  customerAddress: validatedMeter.address,
                  minimumAmount: validatedMeter.minimumAmount,
                }
              : undefined,
          dataDetails:
            category === "data"
              ? {
                  serviceId: dataServiceId,
                  providerName: dataProviderName,
                  productId: chosenPlan?.productId ?? "MTN-40GB-30D",
                  planName: chosenPlan?.databundle ?? "Shared Router Bundle",
                  phoneNumber: routerPhone,
                }
              : undefined,
          payoutDetails:
            category === "payout" && verifiedAccountName
              ? {
                  bankCode,
                  bankName,
                  accountNumber,
                  accountName: verifiedAccountName,
                  narration,
                }
              : undefined,
          roommates: computedShares.map((rm) => ({
            name: rm.name,
            email: rm.email,
            phone: rm.phone || undefined,
            expectedAmount: rm.share,
          })),
        }),
      });

      const json = (await res.json()) as { slug?: string; error?: string };
      if (!res.ok || !json.slug) {
        throw new Error(json.error || "Failed to create pot");
      }

      router.push(`/pot/${json.slug}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not create pot",
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#787774] transition hover:text-[#111111]"
      >
        <ArrowLeft weight="bold" className="h-3.5 w-3.5" />
        Back to campus pots
      </Link>

      <div className="mt-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
          New Shared Pot
        </p>
        <h1 className="mt-1 font-serif text-4xl tracking-[-0.03em] text-[#111111]">
          Set up an automated roommate bill
        </h1>
        <p className="mt-2 text-sm text-[#787774]">
          Validate the meter, router plan, or recipient bank account via Novac
          first, then invite roommates with one shareable link.
        </p>
      </div>

      {/* Category Switcher */}
      <div className="mt-8 grid grid-cols-3 gap-2.5">
        {(
          [
            {
              key: "electricity",
              label: "Prepaid Light",
              sub: "IBEDC & Discos",
              icon: Lightning,
            },
            {
              key: "data",
              label: "Shared Data",
              sub: "Hostel MiFi / SIM",
              icon: WifiHigh,
            },
            {
              key: "payout",
              label: "Bank Payout",
              sub: "Rent, Gas, Repairs",
              icon: Bank,
            },
          ] as const
        ).map(({ key, label, sub, icon: Icon }) => {
          const active = category === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleCategorySwitch(key)}
              className={`flex flex-col items-start rounded-[10px] border p-4 text-left transition ${
                active
                  ? "border-[#111111] bg-[#FFFFFF]"
                  : "border-[#EAEAEA] bg-[#FBFBFA] hover:border-[#D4D4D0]"
              }`}
            >
              <Icon
                weight={active ? "fill" : "bold"}
                className={`h-5 w-5 ${active ? "text-[#111111]" : "text-[#787774]"}`}
              />
              <span className="mt-3 text-sm font-semibold text-[#111111]">
                {label}
              </span>
              <span className="text-[11px] text-[#787774]">{sub}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* Section 1: Pot Details */}
        <div className="rumi-card p-6">
          <h2 className="text-sm font-semibold text-[#111111]">
            1. Pot Details
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#787774]">
                Pot Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Mayfair Flat 4B — Dec IBEDC Light"
                className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#787774]">
                Hostel or Area
              </label>
              <input
                type="text"
                required
                value={hostelOrArea}
                onChange={(e) => setHostelOrArea(e.target.value)}
                placeholder="Mayfair, Ile-Ife"
                className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {OAU_AREAS.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setHostelOrArea(area)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                  hostelOrArea === area
                    ? "bg-[#111111] text-[#FFFFFF]"
                    : "bg-[#F7F6F3] text-[#787774] hover:text-[#111111]"
                }`}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        {/* Section 2: Novac Target Verification */}
        <div className="rumi-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111111]">
              2.{" "}
              {category === "electricity"
                ? "Validate Prepaid Meter via Novac Bills API"
                : category === "data"
                  ? "Select Router Data Plan via Novac Bills API"
                  : "Verify Recipient Bank via Novac Payouts API"}
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#787774]">
              Live Lookup
            </span>
          </div>

          {category === "electricity" && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#787774]">
                    Electricity Disco
                  </label>
                  <select
                    value={elecServiceId}
                    onChange={(e) => {
                      setElecServiceId(e.target.value);
                      setValidatedMeter(null);
                    }}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    {elecProviders.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#787774]">
                    Meter Type
                  </label>
                  <select
                    value={meterType}
                    onChange={(e) =>
                      setMeterType(e.target.value as "prepaid" | "postpaid")
                    }
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    <option value="prepaid">Prepaid</option>
                    <option value="postpaid">Postpaid</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#787774]">
                    Meter Number
                  </label>
                  <input
                    type="text"
                    required
                    value={meterNumber}
                    onChange={(e) => {
                      setMeterNumber(e.target.value);
                      setValidatedMeter(null);
                    }}
                    placeholder="e.g. 45081927364"
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 font-mono text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleValidateMeter}
                  disabled={meterLookupLoading || !meterNumber.trim()}
                  className="rumi-btn-secondary inline-flex h-[38px] items-center justify-center gap-2 px-4 text-xs font-medium"
                >
                  {meterLookupLoading && (
                    <SpinnerGap className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Validate Meter
                </button>
              </div>

              {meterLookupError && (
                <div className="flex items-center gap-2 rounded-[6px] bg-[#FDEBEC] px-3.5 py-2.5 text-xs text-[#9F2F2D]">
                  <WarningCircle weight="fill" className="h-4 w-4 shrink-0" />
                  {meterLookupError}
                </div>
              )}

              {validatedMeter && (
                <div className="rounded-[8px] border border-[#D4E4D1] bg-[#EDF3EC] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346538]">
                      <CheckCircle weight="fill" className="h-4 w-4" />
                      Meter Verified
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#346538]">
                      {validatedMeter.source === "novac_live"
                        ? "Novac Live Bills API"
                        : "Sandbox Preview"}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-[#2F3437] sm:grid-cols-2">
                    <div>
                      <span className="text-[#787774]">Holder: </span>
                      <span className="font-medium text-[#111111]">
                        {validatedMeter.name}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#787774]">Minimum: </span>
                      <span className="font-mono font-medium text-[#111111]">
                        {formatNgn(validatedMeter.minimumAmount)}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[#787774]">Address: </span>
                      <span>{validatedMeter.address}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {category === "data" && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#787774]">
                  Network Provider
                </label>
                <select
                  value={dataServiceId}
                  onChange={(e) => setDataServiceId(e.target.value)}
                  className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                >
                  {dataProviders.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#787774]">
                  Router / MiFi Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={routerPhone}
                  onChange={(e) => setRouterPhone(e.target.value)}
                  placeholder="08067890123"
                  className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 font-mono text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#787774]">
                  Select Data Plan
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {dataPlans.map((plan) => {
                    const active = selectedPlanId === plan.productId;
                    return (
                      <button
                        key={plan.productId}
                        type="button"
                        onClick={() => {
                          setSelectedPlanId(plan.productId);
                          setTargetAmount(plan.amount);
                        }}
                        className={`flex items-center justify-between rounded-[8px] border px-3.5 py-2.5 text-left transition ${
                          active
                            ? "border-[#111111] bg-[#FFFFFF]"
                            : "border-[#EAEAEA] bg-[#FBFBFA] hover:border-[#D4D4D0]"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#111111]">
                            {plan.databundle}
                          </div>
                          {plan.validity && (
                            <div className="text-[11px] text-[#787774]">
                              {plan.validity}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#111111]">
                          {formatNgn(plan.amount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {category === "payout" && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#787774]">
                    Recipient Bank
                  </label>
                  <select
                    value={bankCode}
                    onChange={(e) => {
                      setBankCode(e.target.value);
                      setVerifiedAccountName(null);
                    }}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    {banks.map((b) => (
                      <option key={b.bank_code} value={b.bank_code}>
                        {b.bank_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#787774]">
                    10-Digit Account Number
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      maxLength={10}
                      required
                      value={accountNumber}
                      onChange={(e) => {
                        setAccountNumber(e.target.value.replace(/\D/g, ""));
                        setVerifiedAccountName(null);
                      }}
                      placeholder="0123456789"
                      className="w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 font-mono text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyBank}
                      disabled={bankVerifyLoading || accountNumber.length !== 10}
                      className="rumi-btn-secondary shrink-0 px-3.5 text-xs font-medium"
                    >
                      {bankVerifyLoading ? "Checking..." : "Verify"}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#787774]">
                  Transfer Narration
                </label>
                <input
                  type="text"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  placeholder="e.g. December hostel cooking gas & borehole pumping"
                  className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              {bankVerifyError && (
                <div className="flex items-center gap-2 rounded-[6px] bg-[#FDEBEC] px-3.5 py-2.5 text-xs text-[#9F2F2D]">
                  <WarningCircle weight="fill" className="h-4 w-4 shrink-0" />
                  {bankVerifyError}
                </div>
              )}

              {verifiedAccountName && (
                <div className="flex items-center justify-between rounded-[8px] border border-[#D4E4D1] bg-[#EDF3EC] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#346538]">
                    <CheckCircle weight="fill" className="h-4 w-4" />
                    {verifiedAccountName}
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#346538]">
                    {bankVerifySource === "novac_live"
                      ? "Novac Live Verify"
                      : "Sandbox Preview"}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Amount & Roommate Split */}
        <div className="rumi-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#111111]">
              3. Total Bill &amp; Roommate Split
            </h2>
            <div className="inline-flex rounded-[6px] border border-[#EAEAEA] bg-[#F7F6F3] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSplitMode("equal")}
                className={`rounded-[5px] px-3 py-1 font-medium transition ${
                  splitMode === "equal"
                    ? "bg-[#FFFFFF] text-[#111111]"
                    : "text-[#787774]"
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitMode("custom")}
                className={`rounded-[5px] px-3 py-1 font-medium transition ${
                  splitMode === "custom"
                    ? "bg-[#FFFFFF] text-[#111111]"
                    : "text-[#787774]"
                }`}
              >
                Custom Shares
              </button>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-[#787774]">
              Total Bill Amount (NGN)
            </label>
            <input
              type="number"
              min={100}
              step={100}
              required
              value={targetAmount}
              onChange={(e) =>
                setTargetAmount(Math.max(100, Number(e.target.value) || 0))
              }
              className="mt-1.5 w-full max-w-xs rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 font-mono text-base font-semibold text-[#111111] focus:border-[#111111] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="mt-5 space-y-3">
            {computedShares.map((rm, index) => (
              <div
                key={rm.id}
                className="grid grid-cols-1 gap-2.5 rounded-[8px] border border-[#EAEAEA] bg-[#FBFBFA] p-3.5 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[10px] uppercase tracking-[0.05em] text-[#787774]">
                    {index === 0 ? "You (Creator)" : `Roommate ${index + 1}`}
                  </label>
                  <input
                    type="text"
                    required
                    value={rm.name}
                    onChange={(e) =>
                      updateRoommate(rm.id, "name", e.target.value)
                    }
                    className="mt-1 w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[10px] uppercase tracking-[0.05em] text-[#787774]">
                    Email (For Novac Receipt)
                  </label>
                  <input
                    type="email"
                    required
                    value={rm.email}
                    onChange={(e) =>
                      updateRoommate(rm.id, "email", e.target.value)
                    }
                    className="mt-1 w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                </div>

                <div className="flex items-end justify-between gap-2 sm:col-span-3">
                  <div className="flex-1">
                    <label className="block text-[10px] uppercase tracking-[0.05em] text-[#787774]">
                      Share (NGN)
                    </label>
                    {splitMode === "equal" ? (
                      <div className="mt-1 rounded-[5px] border border-[#EAEAEA] bg-[#F7F6F3] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#111111]">
                        {formatNgn(rm.share)}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        required
                        value={rm.customAmount}
                        onChange={(e) =>
                          updateRoommate(
                            rm.id,
                            "customAmount",
                            Number(e.target.value) || 0,
                          )
                        }
                        className="mt-1 w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#111111] focus:border-[#111111] focus:outline-none"
                      />
                    )}
                  </div>
                  {roommates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRoommate(rm.id)}
                      aria-label="Remove roommate"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] text-[#787774] hover:border-[#9F2F2D] hover:text-[#9F2F2D]"
                    >
                      <Trash weight="bold" className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={addRoommate}
              className="rumi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            >
              <Plus weight="bold" className="h-3.5 w-3.5" />
              Add Roommate
            </button>

            <div className="font-mono text-xs text-[#787774]">
              Assigned:{" "}
              <span
                className={
                  totalAssigned === targetAmount
                    ? "font-semibold text-[#346538]"
                    : "font-semibold text-[#9F2F2D]"
                }
              >
                {formatNgn(totalAssigned)}
              </span>{" "}
              / {formatNgn(targetAmount)}
            </div>
          </div>
        </div>

        {submitError && (
          <div className="flex items-center gap-2 rounded-[8px] border border-[#F2C6C8] bg-[#FDEBEC] px-4 py-3 text-xs text-[#9F2F2D]">
            <WarningCircle weight="fill" className="h-4 w-4 shrink-0" />
            {submitError}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/"
            className="rumi-btn-secondary px-4 py-2.5 text-sm font-medium"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rumi-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
          >
            {submitting ? (
              <>
                <SpinnerGap className="h-4 w-4 animate-spin" />
                Creating Pot...
              </>
            ) : (
              <>
                Create Shareable Pot
                <ArrowRight weight="bold" className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
