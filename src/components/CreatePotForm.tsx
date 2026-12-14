"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bank,
  CheckCircle,
  Lightning,
  LockKey,
  Plus,
  Trash,
  WarningCircle,
  WifiHigh,
} from "@phosphor-icons/react";
import { formatNgn } from "@/lib/format";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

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

function parseInitialCategory(raw: string | null): PotCategory {
  if (raw === "data" || raw === "payout" || raw === "electricity") {
    return raw;
  }
  return "electricity";
}

export function CreatePotForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCategory = parseInitialCategory(searchParams.get("category"));
  const { isSignedIn } = useAuth();
  const { user } = useUser();

  const [category, setCategory] = useState<PotCategory>(initialCategory);
  const [title, setTitle] = useState(
    initialCategory === "data"
      ? "Moremi Hall — Shared MiFi Data"
      : initialCategory === "payout"
        ? "Asherifa Flat — Gas & Water Contribution"
        : "Mayfair Flat 2A — Prepaid Light",
  );
  const [hostelOrArea, setHostelOrArea] = useState("Mayfair, Ile-Ife");
  const [targetAmount, setTargetAmount] = useState(
    initialCategory === "data" ? 10000 : initialCategory === "payout" ? 18000 : 12000,
  );
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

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

  const [dataProviders, setDataProviders] = useState<BillProvider[]>([]);
  const [dataServiceId, setDataServiceId] = useState("");
  const [dataPlans, setDataPlans] = useState<DataPlan[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [routerPhone, setRouterPhone] = useState("08067890123");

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

  const [roommates, setRoommates] = useState<RoommateRow[]>([
    {
      id: "r1",
      name: "",
      email: "",
      phone: "",
      customAmount: 4000,
    },
    {
      id: "r2",
      name: "",
      email: "",
      phone: "",
      customAmount: 4000,
    },
    {
      id: "r3",
      name: "",
      email: "",
      phone: "",
      customAmount: 4000,
    },
  ]);
  const [organizerEdited, setOrganizerEdited] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clerkFullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "";
  const clerkPrimaryEmail = user?.primaryEmailAddress?.emailAddress || "";

  const displayRoommates = useMemo(() => {
    if (organizerEdited || (!clerkFullName && !clerkPrimaryEmail)) {
      return roommates;
    }
    return roommates.map((row, idx) =>
      idx === 0 && row.id === "r1"
        ? {
            ...row,
            name: row.name || clerkFullName,
            email: row.email || clerkPrimaryEmail,
          }
        : row,
    );
  }, [roommates, organizerEdited, clerkFullName, clerkPrimaryEmail]);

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
    if (id === "r1" && (field === "name" || field === "email")) {
      setOrganizerEdited(true);
    }
    setRoommates((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const base =
          id === "r1" && !organizerEdited
            ? {
                ...r,
                name: r.name || clerkFullName,
                email: r.email || clerkPrimaryEmail,
              }
            : r;
        return { ...base, [field]: value };
      }),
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

    if (displayRoommates.some((r) => !r.name.trim() || !r.email.trim())) {
      setError("Every roommate needs a name and email to pay their share.");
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

    const creator = displayRoommates[0];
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
      roommates: displayRoommates.map((r, idx) => ({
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
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-28 sm:pt-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Link
          href="/pots"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#191C1F] transition-[border-color,transform] duration-150 active:scale-[0.97] [@media(hover:hover)]:hover:border-black/30"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>Back to pots</span>
        </Link>

        <div className="mt-5 sm:mt-6">
          <h1 className="font-display text-[32px] font-bold leading-[1.06] tracking-[-0.035em] text-[#191C1F] sm:text-5xl">
            Start a roommate pot
          </h1>
          <p className="mt-2.5 max-w-xl text-sm text-[#525860] sm:text-base">
            Confirm the meter, data bundle, or recipient bank account upfront so
            every roommate knows exactly where funds go.
          </p>
        </div>

        {!isSignedIn ? (
          <div className="rumi-surface mt-7 p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#191C1F] text-white shadow-md">
              <LockKey size={26} weight="fill" />
            </div>
            <h2 className="font-display mt-5 text-2xl font-bold tracking-[-0.03em] text-[#191C1F]">
              Create a rumi account to start a pot
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#525860]">
              Every pot organizer and contributor needs a verified rumi account
              so meter tokens, bank payouts, and instant refunds stay protected.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-up?redirect_url=/create"
                className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Create free account</span>
                <ArrowRight size={15} weight="bold" />
              </Link>
              <Link
                href="/sign-in?redirect_url=/create"
                className="rumi-pill-outline w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Log in</span>
              </Link>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5 sm:mt-8 sm:space-y-6">
          {/* Step 1: Category Selector */}
          <div className="rumi-surface p-5 sm:p-8">
            <h2 className="font-display text-base font-bold text-[#191C1F]">
              1. What are you splitting?
            </h2>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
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
                    className={`flex min-h-[56px] items-start gap-3 rounded-2xl border p-4 text-left transition-[background-color,border-color,color,transform] duration-200 ease-[var(--rumi-ease)] active:scale-[0.98] ${
                      active
                        ? "border-[#191C1F] bg-[#191C1F] text-white shadow-md"
                        : "border-black/10 bg-[#F5F6F8] text-[#191C1F] [@media(hover:hover)]:hover:border-black/25"
                    }`}
                  >
                    <Icon
                      size={20}
                      weight={active ? "fill" : "bold"}
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold">
                        {tab.label}
                      </div>
                      <div
                        className={`mt-0.5 text-xs ${
                          active ? "text-white/70" : "text-[#656B72]"
                        }`}
                      >
                        {tab.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#191C1F]">
                  Pot title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rumi-input"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#191C1F]">
                  Hostel or campus area
                </label>
                <input
                  type="text"
                  required
                  value={hostelOrArea}
                  onChange={(e) => setHostelOrArea(e.target.value)}
                  className="rumi-input"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {OAU_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setHostelOrArea(area)}
                  className={`min-h-[34px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                    hostelOrArea === area
                      ? "bg-[#191C1F] text-white"
                      : "bg-[#F5F6F8] text-[#525860] [@media(hover:hover)]:hover:bg-black/10 [@media(hover:hover)]:hover:text-[#191C1F]"
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Bill Destination Details */}
          <div className="rumi-surface p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#191C1F]">
                2. Bill &amp; payout details
              </h2>
              <span className="rounded-full bg-[#F5F6F8] px-3 py-1 text-[11px] font-medium text-[#525860]">
                {category === "electricity"
                  ? "Meter verified before payment"
                  : category === "data"
                    ? "Instant SIM recharge at 100%"
                    : "Account name verified before payment"}
              </span>
            </div>

            <AnimatePresence mode="wait">
              {category === "electricity" && (
                <motion.div
                  key="category-electricity"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="mt-5 space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Electricity provider (Disco)
                      </label>
                      <select
                        value={elecServiceId}
                        onChange={(e) => {
                          setElecServiceId(e.target.value);
                          setMeterVerified(null);
                        }}
                        className="rumi-input"
                      >
                        {elecProviders.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Meter type
                      </label>
                      <select
                        value={meterType}
                        onChange={(e) =>
                          setMeterType(e.target.value as "prepaid" | "postpaid")
                        }
                        className="rumi-input"
                      >
                        <option value="prepaid">Prepaid (Issues 20-digit token)</option>
                        <option value="postpaid">Postpaid</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Meter number
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={meterNumber}
                        onChange={(e) => {
                          setMeterNumber(e.target.value);
                          setMeterVerified(null);
                        }}
                        placeholder="e.g. 45081927364"
                        className="rumi-input font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={validatingMeter}
                      onClick={handleValidateMeter}
                      className="rumi-pill-dark w-full px-6 py-3 text-xs sm:w-auto sm:py-3.5"
                    >
                      {validatingMeter ? "Validating..." : "Validate Meter"}
                    </button>
                  </div>

                  {meterVerified && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                      className="flex items-start gap-3 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs text-[#0B7A43]"
                    >
                      <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold">{meterVerified.name}</div>
                        <div className="mt-0.5 opacity-90">
                          {meterVerified.address} · Min amount:{" "}
                          {formatNgn(meterVerified.minimumAmount)}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#191C1F]">
                      Total electricity purchase amount (NGN)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1000}
                      step={500}
                      required
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(Number(e.target.value))}
                      className="rumi-input font-mono sm:w-60"
                    />
                  </div>
                </motion.div>
              )}

              {category === "data" && (
                <motion.div
                  key="category-data"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="mt-5 space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Network provider
                      </label>
                      <select
                        value={dataServiceId}
                        onChange={(e) => setDataServiceId(e.target.value)}
                        className="rumi-input"
                      >
                        {dataProviders.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Router / MiFi SIM phone number
                      </label>
                      <input
                        type="tel"
                        required
                        value={routerPhone}
                        onChange={(e) => setRouterPhone(e.target.value)}
                        placeholder="08067890123"
                        className="rumi-input font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#191C1F]">
                      Select data plan (sets pot target automatically)
                    </label>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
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
                            className={`flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-xs transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
                              selected
                                ? "border-[#191C1F] bg-[#191C1F] text-white"
                                : "border-black/10 bg-[#F5F6F8] text-[#191C1F] [@media(hover:hover)]:hover:border-black/25"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold">
                                {plan.databundle}
                              </div>
                              <div
                                className={`text-[11px] ${
                                  selected ? "text-white/70" : "text-[#656B72]"
                                }`}
                              >
                                {plan.validity || "Standard"}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono font-semibold">
                              {formatNgn(plan.amount)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {category === "payout" && (
                <motion.div
                  key="category-payout"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="mt-5 space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Recipient bank
                      </label>
                      <select
                        value={bankCode}
                        onChange={(e) => {
                          setBankCode(e.target.value);
                          setBankVerified(null);
                        }}
                        className="rumi-input"
                      >
                        {banks.map((b) => (
                          <option key={b.bank_code} value={b.bank_code}>
                            {b.bank_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Total payout amount (NGN)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={500}
                        step={500}
                        required
                        value={targetAmount}
                        onChange={(e) => setTargetAmount(Number(e.target.value))}
                        className="rumi-input font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        10-digit account number (Landlord / Vendor)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={accountNumber}
                        onChange={(e) => {
                          setAccountNumber(e.target.value.replace(/\D/g, ""));
                          setBankVerified(null);
                        }}
                        placeholder="0123456789"
                        className="rumi-input font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={verifyingBank}
                      onClick={handleVerifyBank}
                      className="rumi-pill-dark w-full px-6 py-3 text-xs sm:w-auto sm:py-3.5"
                    >
                      {verifyingBank ? "Verifying..." : "Verify Account"}
                    </button>
                  </div>

                  {bankVerified && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                      className="flex items-center gap-2.5 rounded-2xl bg-[#E7F7EE] px-4 py-3.5 text-xs text-[#0B7A43]"
                    >
                      <CheckCircle size={18} weight="fill" className="shrink-0" />
                      <span className="font-semibold">{bankVerified.accountName}</span>
                    </motion.div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#191C1F]">
                      Transfer narration
                    </label>
                    <input
                      type="text"
                      value={payoutNarration}
                      onChange={(e) => setPayoutNarration(e.target.value)}
                      className="rumi-input"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Step 3: Roommate Split Ledger */}
          <div className="rumi-surface p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#191C1F]">
                  3. Roommate shares ({roommates.length} people)
                </h2>
                <p className="mt-0.5 text-xs text-[#656B72]">
                  First roommate is listed as pot organizer.
                </p>
              </div>

              <LayoutGroup id="split-mode-toggle">
                <div className="inline-flex rounded-full bg-[#F5F6F8] p-1 text-xs">
                  {(["equal", "custom"] as const).map((mode) => {
                    const active = splitMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSplitMode(mode)}
                        className={`relative min-h-[36px] rounded-full px-4 py-1.5 font-semibold transition-colors duration-150 ${
                          active
                            ? "text-white"
                            : "text-[#656B72] [@media(hover:hover)]:hover:text-[#191C1F]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="split-mode-pill"
                            transition={{
                              type: "spring",
                              stiffness: 440,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full bg-[#191C1F]"
                          />
                        )}
                        <span className="relative z-10">
                          {mode === "equal" ? "Equal Split" : "Custom"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </div>

            <div className="mt-5 space-y-3">
              {displayRoommates.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid items-center gap-2.5 rounded-2xl border border-black/[0.06] bg-[#F5F6F8] p-3.5 sm:grid-cols-12 sm:p-3"
                >
                  {/* Mobile Row Header */}
                  <div className="flex items-center justify-between sm:hidden">
                    <span className="text-[11px] font-semibold text-[#656B72]">
                      {idx === 0
                        ? "Roommate 1 · Organizer"
                        : `Roommate ${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      disabled={roommates.length <= 1}
                      onClick={() => removeRoommate(row.id)}
                      aria-label={`Remove roommate ${idx + 1}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#656B72] transition active:bg-[#FDECEC] active:text-[#B42318] disabled:opacity-30"
                    >
                      <Trash size={15} weight="bold" />
                    </button>
                  </div>

                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      required
                      placeholder="Full name"
                      value={row.name}
                      onChange={(e) =>
                        updateRoommate(row.id, "name", e.target.value)
                      }
                      className="min-h-[44px] w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-base text-[#191C1F] outline-none focus:border-[#191C1F] sm:min-h-0 sm:text-xs"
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
                      className="min-h-[44px] w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-base text-[#191C1F] outline-none focus:border-[#191C1F] sm:min-h-0 sm:text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    {splitMode === "equal" ? (
                      <div className="flex min-h-[40px] items-center justify-between rounded-xl bg-white/80 px-3 py-2 font-mono text-sm font-semibold text-[#191C1F] sm:min-h-0 sm:text-xs">
                        <span className="font-sans text-xs font-normal text-[#656B72] sm:hidden">
                          Share
                        </span>
                        <span>{formatNgn(equalShares[idx] ?? 0)}</span>
                      </div>
                    ) : (
                      <input
                        type="number"
                        inputMode="numeric"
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
                        className="min-h-[44px] w-full rounded-xl border border-black/10 bg-white px-3 py-2 font-mono text-base text-[#191C1F] outline-none focus:border-[#191C1F] sm:min-h-0 sm:text-xs"
                      />
                    )}
                  </div>
                  <div className="hidden justify-end sm:col-span-1 sm:flex">
                    <button
                      type="button"
                      disabled={roommates.length <= 1}
                      onClick={() => removeRoommate(row.id)}
                      aria-label="Remove roommate"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#656B72] transition hover:bg-[#FDECEC] hover:text-[#B42318] disabled:opacity-30"
                    >
                      <Trash size={15} weight="bold" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
              <button
                type="button"
                onClick={addRoommate}
                className="rumi-pill-outline px-4 py-2 text-xs"
              >
                <Plus size={14} weight="bold" />
                <span>Add Roommate</span>
              </button>

              <div className="font-mono text-xs text-[#656B72]">
                Total:{" "}
                <span className="font-bold text-[#191C1F]">
                  {formatNgn(splitMode === "equal" ? targetAmount : customSum)}
                </span>{" "}
                / {formatNgn(targetAmount)}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3.5 text-xs font-medium text-[#B42318]">
              <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <Link
              href="/pots"
              className="rumi-pill-outline w-full px-6 py-3 text-sm sm:w-auto"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
            >
              <span>{submitting ? "Creating Pot..." : "Launch Pot"}</span>
              <ArrowRight size={16} weight="bold" />
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
