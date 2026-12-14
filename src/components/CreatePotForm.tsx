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

interface RoommateRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  customAmount: number;
}

const OAU_AREAS = [
  "Mayfair, Ile-Ife",
  "Asherifa Estate",
  "Moremi Hall, OAU",
  "Awolowo Hall, OAU",
  "Damico, Ile-Ife",
  "Maintenance, Ile-Ife",
];

function computeEqualShares(total: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

export function CreatePotForm() {
  const router = useRouter();
  const [category, setCategory] = useState<PotCategory>("electricity");
  const [title, setTitle] = useState("Mayfair Flat 2A — Prepaid Light");
  const [hostelOrArea, setHostelOrArea] = useState("Mayfair, Ile-Ife");
  const [targetAmount, setTargetAmount] = useState(12000);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

  // Electricity state
  const [elecProviders, setElecProviders] = useState<BillProvider[]>([]);
  const [elecServiceId, setElecServiceId] = useState("");
  const [meterNumber, setMeterNumber] = useState("45081927364");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [meterVerified, setMeterVerified] = useState<{
    name: string;
    address: string;
    minimumAmount: number;
    source: string;
  } | null>(null);
  const [validatingMeter, setValidatingMeter] = useState(false);

  // Data state
  const [dataProviders, setDataProviders] = useState<BillProvider[]>([]);
  const [dataServiceId, setDataServiceId] = useState("");
  const [dataPlans, setDataPlans] = useState<DataPlan[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [routerPhone, setRouterPhone] = useState("08067890123");

  // Bank payout state
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [payoutNarration, setPayoutNarration] = useState(
    "Off-campus shared bill settlement",
  );
  const [bankVerified, setBankVerified] = useState<{
    accountName: string;
    source: string;
  } | null>(null);
  const [verifyingBank, setVerifyingBank] = useState(false);

  // Roommates (first row is creator)
  const [roommates, setRoommates] = useState<RoommateRow[]>([
    {
      id: "r1",
      name: "Tunde Adeyemi",
      email: "tunde.adeyemi@student.oauife.edu.ng",
      phone: "08031234567",
      customAmount: 4000,
    },
    {
      id: "r2",
      name: "Chidinma Okafor",
      email: "chidinma.okafor@student.oauife.edu.ng",
      phone: "08142345678",
      customAmount: 4000,
    },
    {
      id: "r3",
      name: "Seyi Ogunleye",
      email: "seyi.ogunleye@student.oauife.edu.ng",
      phone: "09053456789",
      customAmount: 4000,
    },
  ]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Load providers for selected category
  useEffect(() => {
    let active = true;
    if (category === "electricity" && elecProviders.length === 0) {
      fetch("/api/novac/providers?type=electricity")
        .then((r) => r.json())
        .then((res: { data?: BillProvider[] }) => {
          if (!active || !res.data) return;
          setElecProviders(res.data);
          if (res.data[0]) setElecServiceId(res.data[0].code);
        })
        .catch(() => {});
    } else if (category === "data" && dataProviders.length === 0) {
      fetch("/api/novac/providers?type=data")
        .then((r) => r.json())
        .then((res: { data?: BillProvider[] }) => {
          if (!active || !res.data) return;
          setDataProviders(res.data);
          if (res.data[0]) setDataServiceId(res.data[0].code);
        })
        .catch(() => {});
    } else if (category === "payout" && banks.length === 0) {
      fetch("/api/novac/providers?type=banks")
        .then((r) => r.json())
        .then((res: { data?: BankItem[] }) => {
          if (!active || !res.data) return;
          setBanks(res.data);
          if (res.data[0]) setBankCode(res.data[0].bank_code);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [category, elecProviders.length, dataProviders.length, banks.length]);

  // Load data plans when data provider changes
  useEffect(() => {
    if (category !== "data" || !dataServiceId) return;
    let active = true;
    fetch(
      `/api/novac/providers?type=dataplans&serviceId=${encodeURIComponent(dataServiceId)}`,
    )
      .then((r) => r.json())
      .then((res: { data?: DataPlan[] }) => {
        if (!active || !res.data) return;
        setDataPlans(res.data);
        if (res.data[0]) {
          setSelectedProductId(res.data[0].productId);
          setTargetAmount(res.data[0].amount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [category, dataServiceId]);

  const equalShares = useMemo(
    () => computeEqualShares(targetAmount, roommates.length),
    [targetAmount, roommates.length],
  );

  const customSum = useMemo(
    () => roommates.reduce((sum, r) => sum + (Number(r.customAmount) || 0), 0),
    [roommates],
  );

  const handleCategorySwitch = (next: PotCategory) => {
    setCategory(next);
    setError(null);
    if (next === "electricity") {
      setTitle("Mayfair Flat 2A — Prepaid Light");
      setTargetAmount(12000);
    } else if (next === "data") {
      setTitle("Moremi Hall — Shared MiFi Data");
      setTargetAmount(10000);
    } else {
      setTitle("Asherifa Flat — Gas & Water Contribution");
      setTargetAmount(18000);
    }
  };

  const handleValidateMeter = async () => {
    setError(null);
    setValidatingMeter(true);
    try {
      const provider = elecProviders.find((p) => p.code === elecServiceId);
      const res = await fetch("/api/novac/validate-meter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: elecServiceId,
          meterNumber,
          providerName: provider?.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Meter validation failed");
        setMeterVerified(null);
      } else {
        setMeterVerified({
          name: data.detail.name,
          address: data.detail.address,
          minimumAmount: data.detail.minimumAmount ?? 1000,
          source: data.source,
        });
      }
    } catch {
      setError("Network error while validating meter.");
    } finally {
      setValidatingMeter(false);
    }
  };

  const handleVerifyBank = async () => {
    setError(null);
    setVerifyingBank(true);
    try {
      const bank = banks.find((b) => b.bank_code === bankCode);
      const res = await fetch("/api/novac/verify-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          accountNumber,
          bankName: bank?.bank_name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Bank account verification failed");
        setBankVerified(null);
      } else {
        setBankVerified({
          accountName: data.accountName,
          source: data.source,
        });
      }
    } catch {
      setError("Network error while verifying bank account.");
    } finally {
      setVerifyingBank(false);
    }
  };

  const addRoommate = () => {
    setRoommates((prev) => [
      ...prev,
      {
        id: `r-${Date.now()}`,
        name: "",
        email: "",
        phone: "",
        customAmount: 0,
      },
    ]);
  };

  const removeRoommate = (id: string) => {
    if (roommates.length <= 1) return;
    setRoommates((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRoommate = (
    id: string,
    field: keyof RoommateRow,
    value: string | number,
  ) => {
    setRoommates((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (splitMode === "custom" && customSum !== targetAmount) {
      setError(
        `Custom shares sum to ${formatNgn(customSum)} but target is ${formatNgn(targetAmount)}.`,
      );
      return;
    }

    if (roommates.some((r) => !r.name.trim() || !r.email.trim())) {
      setError("Every roommate needs a name and email for Novac Checkout.");
      return;
    }

    if (category === "electricity" && !meterVerified) {
      setError("Validate the electricity meter number before creating the pot.");
      return;
    }

    if (category === "payout" && !bankVerified) {
      setError("Verify the recipient bank account name before creating the pot.");
      return;
    }

    const creator = roommates[0];
    const elecProvider = elecProviders.find((p) => p.code === elecServiceId);
    const dataProvider = dataProviders.find((p) => p.code === dataServiceId);
    const dataPlan = dataPlans.find((p) => p.productId === selectedProductId);
    const bankItem = banks.find((b) => b.bank_code === bankCode);

    const payload = {
      title,
      hostelOrArea,
      category,
      creatorName: creator.name,
      creatorEmail: creator.email,
      targetAmount,
      splitMode,
      electricityDetails:
        category === "electricity" && meterVerified
          ? {
              serviceId: elecServiceId,
              providerName: elecProvider?.name ?? elecServiceId,
              meterNumber,
              meterType,
              customerName: meterVerified.name,
              customerAddress: meterVerified.address,
              minimumAmount: meterVerified.minimumAmount,
            }
          : undefined,
      dataDetails:
        category === "data" && dataPlan
          ? {
              serviceId: dataServiceId,
              providerName: dataProvider?.name ?? dataServiceId,
              productId: dataPlan.productId,
              planName: `${dataPlan.databundle}${dataPlan.validity ? ` (${dataPlan.validity})` : ""}`,
              phoneNumber: routerPhone,
            }
          : undefined,
      payoutDetails:
        category === "payout" && bankVerified
          ? {
              bankCode,
              bankName: bankItem?.bank_name ?? bankCode,
              accountNumber,
              accountName: bankVerified.accountName,
              narration: payoutNarration,
            }
          : undefined,
      roommates: roommates.map((r, idx) => ({
        name: r.name,
        email: r.email,
        phone: r.phone || undefined,
        expectedAmount:
          splitMode === "equal" ? equalShares[idx] : Number(r.customAmount),
      })),
    };

    setSubmitting(true);
    try {
      const res = await fetch("/api/pots/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create pot");
      } else {
        router.push(`/pot/${data.slug}`);
      }
    } catch {
      setError("Network error while creating pot.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 pb-28 pt-10 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#787774] transition hover:text-[#111111]"
      >
        <ArrowLeft size={14} weight="bold" />
        <span>Back to pots</span>
      </Link>

      <div className="mt-5">
        <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
          New Shared Pot
        </div>
        <h1 className="mt-1 font-serif text-4xl tracking-[-0.03em] text-[#111111]">
          Set up your roommate bill.
        </h1>
        <p className="mt-2 text-sm text-[#787774]">
          Validate the meter, bundle, or recipient account upfront via Novac so
          every roommate knows exactly where funds go.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        {/* Step 1: Category Selector */}
        <div className="rumi-card p-6">
          <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            1. What are you splitting?
          </label>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {[
              {
                id: "electricity" as const,
                label: "Prepaid Light",
                sub: "IBEDC & Discos",
                icon: Lightning,
              },
              {
                id: "data" as const,
                label: "Shared Data",
                sub: "Hostel MiFi / Router",
                icon: WifiHigh,
              },
              {
                id: "payout" as const,
                label: "Bank Payout",
                sub: "Rent, Gas, Repairs",
                icon: Bank,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategorySwitch(tab.id)}
                  className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition ${
                    active
                      ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                      : "border-[#EAEAEA] bg-[#FBFBFA] text-[#111111] hover:border-[#D4D4D0]"
                  }`}
                >
                  <Icon
                    size={18}
                    weight={active ? "fill" : "bold"}
                    className="mt-0.5 shrink-0"
                  />
                  <div>
                    <div className="text-xs font-semibold">{tab.label}</div>
                    <div
                      className={`text-[11px] ${
                        active ? "text-[#D4D4D0]" : "text-[#787774]"
                      }`}
                    >
                      {tab.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#111111]">
                Pot Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111111]">
                Hostel / Campus Area
              </label>
              <input
                type="text"
                required
                value={hostelOrArea}
                onChange={(e) => setHostelOrArea(e.target.value)}
                className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {OAU_AREAS.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setHostelOrArea(area)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                  hostelOrArea === area
                    ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                    : "border-[#EAEAEA] bg-[#FBFBFA] text-[#787774] hover:border-[#D4D4D0] hover:text-[#111111]"
                }`}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Novac Destination Details & Live Validation */}
        <div className="rumi-card p-6">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              2. Novac Fulfillment Destination
            </label>
            <span className="font-mono text-[11px] text-[#787774]">
              {category === "electricity"
                ? "POST /BillsPayment/validatemeternumber"
                : category === "data"
                  ? "GET /BillsPayment/dataplans"
                  : "POST /api/v1/banks/account/verify"}
            </span>
          </div>

          {category === "electricity" && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Electricity Provider (Disco)
                  </label>
                  <select
                    value={elecServiceId}
                    onChange={(e) => {
                      setElecServiceId(e.target.value);
                      setMeterVerified(null);
                    }}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
                  >
                    {elecProviders.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Meter Type
                  </label>
                  <select
                    value={meterType}
                    onChange={(e) =>
                      setMeterType(e.target.value as "prepaid" | "postpaid")
                    }
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
                  >
                    <option value="prepaid">Prepaid (Issues 20-digit token)</option>
                    <option value="postpaid">Postpaid</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#111111]">
                    Meter Number
                  </label>
                  <input
                    type="text"
                    required
                    value={meterNumber}
                    onChange={(e) => {
                      setMeterNumber(e.target.value);
                      setMeterVerified(null);
                    }}
                    placeholder="e.g. 45081927364"
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <button
                  type="button"
                  disabled={validatingMeter}
                  onClick={handleValidateMeter}
                  className="rounded-[6px] bg-[#111111] px-4 py-2 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#333333] disabled:opacity-50"
                >
                  {validatingMeter ? "Validating..." : "Validate Meter"}
                </button>
              </div>

              {meterVerified && (
                <div className="flex items-start gap-3 rounded-lg border border-[#EAEAEA] bg-[#EDF3EC] px-4 py-3 text-xs text-[#346538]">
                  <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold">{meterVerified.name}</div>
                    <div className="mt-0.5 text-[11px] opacity-90">
                      {meterVerified.address} • Min amount:{" "}
                      {formatNgn(meterVerified.minimumAmount)}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#111111]">
                  Total Electricity Purchase Amount (NGN)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  required
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#111111] outline-none focus:border-[#111111] sm:w-56"
                />
              </div>
            </div>
          )}

          {category === "data" && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Network Provider
                  </label>
                  <select
                    value={dataServiceId}
                    onChange={(e) => setDataServiceId(e.target.value)}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
                  >
                    {dataProviders.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Router / MiFi SIM Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={routerPhone}
                    onChange={(e) => setRouterPhone(e.target.value)}
                    placeholder="08067890123"
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111111]">
                  Select Data Plan (Sets Pot Target Automatically)
                </label>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {dataPlans.map((plan) => {
                    const selected = selectedProductId === plan.productId;
                    return (
                      <button
                        key={plan.productId}
                        type="button"
                        onClick={() => {
                          setSelectedProductId(plan.productId);
                          setTargetAmount(plan.amount);
                        }}
                        className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs transition ${
                          selected
                            ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                            : "border-[#EAEAEA] bg-[#FBFBFA] text-[#111111] hover:border-[#D4D4D0]"
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{plan.databundle}</div>
                          <div
                            className={`text-[10px] ${
                              selected ? "text-[#D4D4D0]" : "text-[#787774]"
                            }`}
                          >
                            {plan.validity || "Standard"}
                          </div>
                        </div>
                        <span className="font-mono font-semibold">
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
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Recipient Bank
                  </label>
                  <select
                    value={bankCode}
                    onChange={(e) => {
                      setBankCode(e.target.value);
                      setBankVerified(null);
                    }}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
                  >
                    {banks.map((b) => (
                      <option key={b.bank_code} value={b.bank_code}>
                        {b.bank_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111]">
                    Total Payout Amount (NGN)
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#111111]">
                    10-Digit Account Number (Landlord / Vendor)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    required
                    value={accountNumber}
                    onChange={(e) => {
                      setAccountNumber(e.target.value.replace(/\D/g, ""));
                      setBankVerified(null);
                    }}
                    placeholder="0123456789"
                    className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <button
                  type="button"
                  disabled={verifyingBank}
                  onClick={handleVerifyBank}
                  className="rounded-[6px] bg-[#111111] px-4 py-2 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#333333] disabled:opacity-50"
                >
                  {verifyingBank ? "Verifying..." : "Verify Account"}
                </button>
              </div>

              {bankVerified && (
                <div className="flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#EDF3EC] px-4 py-3 text-xs text-[#346538]">
                  <CheckCircle size={16} weight="fill" className="shrink-0" />
                  <span className="font-semibold">{bankVerified.accountName}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#111111]">
                  Transfer Narration
                </label>
                <input
                  type="text"
                  value={payoutNarration}
                  onChange={(e) => setPayoutNarration(e.target.value)}
                  className="mt-1.5 w-full rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Roommate Split Ledger */}
        <div className="rumi-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
                3. Roommate Shares ({roommates.length} people)
              </label>
              <p className="text-xs text-[#787774]">
                First person is listed as pot organizer.
              </p>
            </div>

            <div className="inline-flex rounded-[6px] border border-[#EAEAEA] bg-[#FBFBFA] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSplitMode("equal")}
                className={`rounded-[4px] px-3 py-1 font-medium transition ${
                  splitMode === "equal"
                    ? "bg-[#111111] text-[#FFFFFF]"
                    : "text-[#787774]"
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitMode("custom")}
                className={`rounded-[4px] px-3 py-1 font-medium transition ${
                  splitMode === "custom"
                    ? "bg-[#111111] text-[#FFFFFF]"
                    : "text-[#787774]"
                }`}
              >
                Custom
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {roommates.map((row, idx) => (
              <div
                key={row.id}
                className="grid items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={row.name}
                    onChange={(e) =>
                      updateRoommate(row.id, "name", e.target.value)
                    }
                    className="w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    value={row.email}
                    onChange={(e) =>
                      updateRoommate(row.id, "email", e.target.value)
                    }
                    className="w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div className="sm:col-span-3">
                  {splitMode === "equal" ? (
                    <div className="rounded-[5px] border border-[#EAEAEA] bg-[#F7F6F3] px-2.5 py-1.5 font-mono text-xs font-medium text-[#111111]">
                      {formatNgn(equalShares[idx] ?? 0)}
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={1}
                      required
                      value={row.customAmount}
                      onChange={(e) =>
                        updateRoommate(
                          row.id,
                          "customAmount",
                          Number(e.target.value),
                        )
                      }
                      className="w-full rounded-[5px] border border-[#EAEAEA] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#111111] outline-none focus:border-[#111111]"
                    />
                  )}
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    disabled={roommates.length <= 1}
                    onClick={() => removeRoommate(row.id)}
                    aria-label="Remove roommate"
                    className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[#787774] transition hover:bg-[#FDEBEC] hover:text-[#9F2F2D] disabled:opacity-30"
                  >
                    <Trash size={14} weight="bold" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEAEA] pt-4">
            <button
              type="button"
              onClick={addRoommate}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#111111] transition hover:border-[#D4D4D0]"
            >
              <Plus size={13} weight="bold" />
              <span>Add Roommate</span>
            </button>

            <div className="font-mono text-xs text-[#787774]">
              Total:{" "}
              <span className="font-semibold text-[#111111]">
                {formatNgn(splitMode === "equal" ? targetAmount : customSum)}
              </span>{" "}
              / {formatNgn(targetAmount)}
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2.5 rounded-lg border border-[#EAEAEA] bg-[#FDEBEC] px-4 py-3 text-xs text-[#9F2F2D]">
            <WarningCircle size={16} weight="bold" className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/"
            className="rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-4 py-2.5 text-xs font-medium text-[#111111]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-[6px] bg-[#111111] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#333333] active:scale-[0.98] disabled:opacity-50"
          >
            <span>{submitting ? "Creating Pot..." : "Launch Pot & Get Share Link"}</span>
            <ArrowRight size={15} weight="bold" />
          </button>
        </div>
      </form>
    </div>
  );
}
