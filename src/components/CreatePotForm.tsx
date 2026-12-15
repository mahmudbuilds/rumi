"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  Bank,
  CheckCircle,
  HouseLine,
  Lightning,
  LinkSimple,
  LockKey,
  MagnifyingGlass,
  Minus,
  Plus,
  Sparkle,
  Trash,
  Users,
  WarningCircle,
  WifiHigh,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn } from "@/lib/format";
import {
  useConvexConfigured,
  useConvexViewerSession,
} from "./ConvexClientProvider";
import { SearchableSelect, type SearchableOption } from "./SearchableSelect";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

type PotCategory = "electricity" | "data" | "payout";
type DataPlanTier = "all" | "short" | "monthly" | "router";

const TITLE_SUGGESTIONS: Record<PotCategory, string[]> = {
  electricity: [
    "Prepaid Light — Monthly",
    "Flat Electricity Top-Up",
    "Weekend Meter Units",
  ],
  data: [
    "Shared MiFi Data",
    "Monthly Flat Wi-Fi",
    "Router Data Renewal",
  ],
  payout: [
    "House Rent Split",
    "Cooking Gas Refill",
    "Water & Estate Dues",
  ],
};

const ELECTRICITY_AMOUNT_PRESETS = [5000, 10000, 15000, 20000, 30000, 50000];
const PAYOUT_AMOUNT_PRESETS = [5000, 10000, 20000, 50000, 100000];
const PAYOUT_NARRATION_PRESETS = [
  "House rent",
  "Cooking gas",
  "Water & waste",
  "Estate dues",
  "House repairs",
  "Groceries",
];

const POPULAR_BANK_QUICK_PICKS = [
  "Guaranty Trust Bank",
  "OPay",
  "Access Bank",
  "Zenith Bank",
  "Kuda",
  "Moniepoint",
  "PalmPay",
  "United Bank for Africa",
  "First Bank",
];

function getBankKeywords(bankName: string): string {
  const lower = bankName.toLowerCase();
  const extra: string[] = [];
  if (lower.includes("guaranty trust")) extra.push("gtb", "gtbank", "gtco");
  if (lower.includes("united bank for africa")) extra.push("uba");
  if (lower.includes("first city monument")) extra.push("fcmb");
  if (lower.includes("first bank")) extra.push("fbn", "firstbank");
  if (lower.includes("opay")) extra.push("paycom", "o-pay");
  if (lower.includes("palmpay")) extra.push("palm pay");
  if (lower.includes("moniepoint")) extra.push("teamapt");
  if (lower.includes("kuda")) extra.push("kuda bank");
  if (lower.includes("stanbic")) extra.push("ibtc");
  if (lower.includes("wema")) extra.push("alat");
  if (lower.includes("zenith")) extra.push("zba");
  if (lower.includes("momo")) extra.push("mtn");
  if (lower.includes("smartcash")) extra.push("airtel");
  return extra.join(" ");
}

function classifyDataPlanTier(plan: DataPlan): Exclude<DataPlanTier, "all"> {
  const text = `${plan.databundle} ${plan.validity ?? ""}`.toLowerCase();
  if (
    text.includes("router") ||
    text.includes("mifi") ||
    text.includes("broadband") ||
    text.includes("unlimited") ||
    plan.amount >= 10000
  ) {
    return "router";
  }
  if (
    text.includes("daily") ||
    text.includes("1 day") ||
    text.includes("2 day") ||
    text.includes("3 day") ||
    text.includes("7 day") ||
    text.includes("weekly") ||
    text.includes("14 day")
  ) {
    return "short";
  }
  return "monthly";
}

interface BillProvider {
  name: string;
  code: string;
  region?: string;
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
  claimedByUserId?: string;
  customAmount: number;
}

interface SelectedHouseholdInfo {
  slug: string;
  name: string;
  area?: string;
  members: Array<{
    _id: string;
    userId?: string;
    name: string;
    email?: string;
    phone?: string;
  }>;
}

function HouseholdSelectorBanner({
  initialSlug,
  selectedSlug,
  onSelect,
}: {
  initialSlug: string | null;
  selectedSlug: string;
  onSelect: (hh: SelectedHouseholdInfo | null) => void;
}) {
  const { viewerToken, isSessionReady } = useConvexViewerSession();
  const households = useQuery(
    api.households.listForViewer,
    isSessionReady && viewerToken ? { viewerToken } : "skip",
  );
  const autoAppliedRef = useRef(false);

  useEffect(() => {
    if (!initialSlug || autoAppliedRef.current || !households) return;
    const match = households.find((h) => h.household.slug === initialSlug);
    if (match) {
      autoAppliedRef.current = true;
      onSelect({
        slug: match.household.slug,
        name: match.household.name,
        area: match.household.area,
        members: match.members.map((m) => ({
          _id: m._id,
          userId: m.userId,
          name: m.name,
          email: m.email,
          phone: m.phone,
        })),
      });
    }
  }, [initialSlug, households, onSelect]);

  if (!households) return null;

  return (
    <div className="rumi-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#0075EB]">
            <HouseLine size={18} weight="fill" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-[#191C1F]">
              Link to a Household (optional)
            </h2>
            <p className="text-xs text-[#656B72]">
              Pick a saved flat to auto-fill your roommates and log this bill in
              your household history.
            </p>
          </div>
        </div>
        <Link
          href="/households"
          className="text-xs font-semibold text-[#0075EB] hover:underline"
        >
          Manage households
        </Link>
      </div>

      {households.length === 0 ? (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F6F8] px-4 py-3 text-xs text-[#525860]">
          <span>
            No saved households yet — create one to reuse your roommate list
            across every bill.
          </span>
          <Link
            href="/households"
            className="font-semibold text-[#191C1F] underline underline-offset-2"
          >
            Create household
          </Link>
        </div>
      ) : (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedSlug === ""
                ? "bg-[#191C1F] text-white"
                : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
            }`}
          >
            Standalone pot
          </button>
          {households.map((item) => {
            const active = selectedSlug === item.household.slug;
            return (
              <button
                key={item.household._id}
                type="button"
                onClick={() =>
                  onSelect({
                    slug: item.household.slug,
                    name: item.household.name,
                    area: item.household.area,
                    members: item.members.map((m) => ({
                      _id: m._id,
                      userId: m.userId,
                      name: m.name,
                      email: m.email,
                      phone: m.phone,
                    })),
                  })
                }
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#191C1F] text-white"
                    : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
                }`}
              >
                <HouseLine size={13} weight={active ? "fill" : "bold"} />
                <span>{item.household.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-white text-[#656B72]"
                  }`}
                >
                  {item.memberCount}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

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
  const initialHouseholdSlug = searchParams.get("household");
  const { isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const convexConfigured = useConvexConfigured();

  const [selectedHousehold, setSelectedHousehold] =
    useState<SelectedHouseholdInfo | null>(null);
  const [category, setCategory] = useState<PotCategory>(initialCategory);
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState(
    initialCategory === "data" ? 11000 : initialCategory === "payout" ? 20000 : 12000,
  );
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

  const [elecProviders, setElecProviders] = useState<BillProvider[]>([]);
  const [elecLoaded, setElecLoaded] = useState(false);
  const [elecServiceId, setElecServiceId] = useState("");
  const [meterNumber, setMeterNumber] = useState("");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [meterVerified, setMeterVerified] = useState<{
    name: string;
    address: string;
    minimumAmount: number;
    source: string;
  } | null>(null);
  const [validatingMeter, setValidatingMeter] = useState(false);

  const [dataProviders, setDataProviders] = useState<BillProvider[]>([]);
  const [dataProvidersLoaded, setDataProvidersLoaded] = useState(false);
  const [dataServiceId, setDataServiceId] = useState("");
  const [dataPlans, setDataPlans] = useState<DataPlan[]>([]);
  const [dataPlansSource, setDataPlansSource] = useState<
    "novac_live" | "sandbox_catalog" | null
  >(null);
  const [dataPlansRefreshNonce, setDataPlansRefreshNonce] = useState(0);
  const [loadedPlansKey, setLoadedPlansKey] = useState("");
  const [dataPlanQuery, setDataPlanQuery] = useState("");
  const [dataPlanTier, setDataPlanTier] = useState<DataPlanTier>("all");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [routerPhone, setRouterPhone] = useState("");

  const [banks, setBanks] = useState<BankItem[]>([]);
  const [banksLoaded, setBanksLoaded] = useState(false);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [payoutNarration, setPayoutNarration] = useState("");
  const [bankVerified, setBankVerified] = useState<{
    accountName: string;
    source: string;
  } | null>(null);
  const [verifyingBank, setVerifyingBank] = useState(false);

  const loadingElecProviders =
    category === "electricity" && elecProviders.length === 0 && !elecLoaded;
  const loadingDataProviders =
    category === "data" && dataProviders.length === 0 && !dataProvidersLoaded;
  const loadingBanks =
    category === "payout" && banks.length === 0 && !banksLoaded;
  const activePlansKey = dataServiceId
    ? `${dataServiceId}:${dataPlansRefreshNonce}`
    : "";
  const loadingDataPlans =
    category === "data" &&
    Boolean(activePlansKey) &&
    loadedPlansKey !== activePlansKey;

  const handleSelectDataProvider = (nextServiceId: string) => {
    setDataServiceId(nextServiceId);
    setDataPlanQuery("");
    setDataPlanTier("all");
  };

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

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clerkFullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "";
  const clerkPrimaryEmail = user?.primaryEmailAddress?.emailAddress || "";

  const handleSelectHousehold = useCallback(
    (hh: SelectedHouseholdInfo | null) => {
      setSelectedHousehold(hh);
      if (!hh) {
        setRoommates((prev) => {
          const count = Math.max(1, prev.length);
          const shares = computeEqualShares(targetAmount, count);
          return Array.from({ length: count }, (_, idx) => ({
            id: idx === 0 ? "r1" : `r-${idx + 1}`,
            name: idx === 0 ? clerkFullName : "",
            email: idx === 0 ? clerkPrimaryEmail : "",
            phone: "",
            customAmount: shares[idx] ?? 0,
          }));
        });
        return;
      }

      const normalizedMe = clerkPrimaryEmail.trim().toLowerCase();
      const sorted = [...hh.members].sort((a, b) => {
        const aIsMe =
          (Boolean(userId) && a.userId === userId) ||
          (Boolean(normalizedMe) && a.email?.toLowerCase() === normalizedMe);
        const bIsMe =
          (Boolean(userId) && b.userId === userId) ||
          (Boolean(normalizedMe) && b.email?.toLowerCase() === normalizedMe);
        if (aIsMe && !bIsMe) return -1;
        if (!aIsMe && bIsMe) return 1;
        return 0;
      });

      const nextCount = Math.max(1, sorted.length);
      const shares = computeEqualShares(targetAmount, nextCount);
      setRoommates(
        sorted.map((m, idx) => ({
          id: idx === 0 ? "r1" : `hh-${m._id}`,
          name: idx === 0 ? m.name || clerkFullName : m.name,
          email: idx === 0 ? m.email || clerkPrimaryEmail : m.email || "",
          phone: m.phone || "",
          claimedByUserId: m.userId,
          customAmount: shares[idx] ?? 0,
        })),
      );
    },
    [clerkFullName, clerkPrimaryEmail, targetAmount, userId],
  );

  const displayRoommates = useMemo(() => {
    if (!clerkFullName && !clerkPrimaryEmail) {
      return roommates;
    }
    return roommates.map((row, idx) =>
      idx === 0
        ? {
            ...row,
            name: row.name || clerkFullName,
            email: row.email || clerkPrimaryEmail,
          }
        : row,
    );
  }, [roommates, clerkFullName, clerkPrimaryEmail]);

  useEffect(() => {
    let active = true;
    if (category === "electricity" && elecProviders.length === 0) {
      fetch("/api/novac/providers?type=electricity")
        .then((r) => r.json())
        .then((res: { data?: BillProvider[] }) => {
          if (!active || !res.data) return;
          const sorted = [...res.data].sort((a, b) =>
            a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
          );
          setElecProviders(sorted);
          if (sorted[0]) setElecServiceId(sorted[0].code);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setElecLoaded(true);
        });
    } else if (category === "data" && dataProviders.length === 0) {
      fetch("/api/novac/providers?type=data")
        .then((r) => r.json())
        .then((res: { data?: BillProvider[] }) => {
          if (!active || !res.data) return;
          const sorted = [...res.data].sort((a, b) =>
            a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
          );
          setDataProviders(sorted);
          const preferred =
            sorted.find((p) => p.name.toLowerCase().includes("mtn")) ?? sorted[0];
          if (preferred) setDataServiceId(preferred.code);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setDataProvidersLoaded(true);
        });
    } else if (category === "payout" && banks.length === 0) {
      fetch("/api/novac/providers?type=banks")
        .then((r) => r.json())
        .then((res: { data?: BankItem[] }) => {
          if (!active || !res.data) return;
          const sorted = [...res.data].sort((a, b) =>
            a.bank_name.localeCompare(b.bank_name, "en", {
              sensitivity: "base",
            }),
          );
          setBanks(sorted);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setBanksLoaded(true);
        });
    }
    return () => {
      active = false;
    };
  }, [category, elecProviders.length, dataProviders.length, banks.length]);

  useEffect(() => {
    if (category !== "data" || !dataServiceId) return;
    let active = true;
    const key = `${dataServiceId}:${dataPlansRefreshNonce}`;
    fetch(
      `/api/novac/providers?type=dataplans&serviceId=${encodeURIComponent(dataServiceId)}&t=${dataPlansRefreshNonce}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then(
        (res: {
          source?: "novac_live" | "sandbox_catalog";
          data?: DataPlan[];
        }) => {
          if (!active || !res.data) return;
          const sorted = [...res.data].sort((a, b) => a.amount - b.amount);
          setDataPlans(sorted);
          setDataPlansSource(res.source ?? null);
          const defaultPlan =
            sorted.find((p) => p.amount >= 5000 && p.amount <= 15000) ??
            sorted[0];
          if (defaultPlan) {
            setSelectedProductId(defaultPlan.productId);
            setTargetAmount(defaultPlan.amount);
          }
        },
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedPlansKey(key);
      });
    return () => {
      active = false;
    };
  }, [category, dataServiceId, dataPlansRefreshNonce]);

  const bankOptions = useMemo<SearchableOption[]>(
    () =>
      banks.map((b) => ({
        value: b.bank_code,
        label: b.bank_name,
        keywords: getBankKeywords(b.bank_name),
      })),
    [banks],
  );

  const electricityOptions = useMemo<SearchableOption[]>(
    () =>
      elecProviders.map((p) => ({
        value: p.code,
        label: p.name,
        subtitle: p.region,
        keywords: `${p.code} ${p.region ?? ""}`,
      })),
    [elecProviders],
  );

  const dataProviderOptions = useMemo<SearchableOption[]>(
    () =>
      dataProviders.map((p) => ({
        value: p.code,
        label: p.name,
        keywords: p.code,
      })),
    [dataProviders],
  );

  const filteredDataPlans = useMemo(() => {
    const q = dataPlanQuery.trim().toLowerCase();
    return dataPlans.filter((plan) => {
      if (dataPlanTier !== "all" && classifyDataPlanTier(plan) !== dataPlanTier) {
        return false;
      }
      if (q) {
        const haystack =
          `${plan.databundle} ${plan.validity ?? ""} ${plan.amount}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [dataPlans, dataPlanQuery, dataPlanTier]);

  const selectedDataPlan = useMemo(
    () => dataPlans.find((p) => p.productId === selectedProductId) ?? null,
    [dataPlans, selectedProductId],
  );

  const equalShares = useMemo(
    () => computeEqualShares(targetAmount, roommates.length),
    [targetAmount, roommates.length],
  );

  const customSum = useMemo(
    () => roommates.reduce((sum, r) => sum + (Number(r.customAmount) || 0), 0),
    [roommates],
  );

  const customDiff = targetAmount - customSum;

  const autoBalanceCustomShares = () => {
    setRoommates((prev) => {
      const shares = computeEqualShares(targetAmount, prev.length);
      return prev.map((r, i) => ({ ...r, customAmount: shares[i] ?? 0 }));
    });
  };

  const handleCategorySwitch = (next: PotCategory) => {
    setCategory(next);
    setError(null);
    if (next === "electricity") {
      setTargetAmount(12000);
    } else if (next === "data") {
      setTargetAmount(selectedDataPlan?.amount ?? 11000);
    } else {
      setTargetAmount(20000);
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
    setRoommates((prev) => {
      if (prev.length >= 25) return prev;
      return [
        ...prev,
        {
          id: `r-${Date.now()}-${prev.length}`,
          name: "",
          email: "",
          phone: "",
          customAmount: 0,
        },
      ];
    });
  };

  const removeRoommate = (id: string) => {
    if (roommates.length <= 1) return;
    setRoommates((prev) => prev.filter((r) => r.id !== id));
  };

  const setRoommateCount = (targetCount: number) => {
    setRoommates((prev) => {
      const nextCount = Math.min(25, Math.max(1, targetCount));
      if (nextCount === prev.length) return prev;
      if (nextCount > prev.length) {
        const added = Array.from({ length: nextCount - prev.length }, (_, i) => ({
          id: `r-${Date.now()}-${i}`,
          name: "",
          email: "",
          phone: "",
          customAmount: 0,
        }));
        return [...prev, ...added];
      }
      return prev.slice(0, nextCount);
    });
  };

  const adjustRoommateCount = (delta: number) => {
    setRoommateCount(roommates.length + delta);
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

    const creator = displayRoommates[0];
    const creatorName = creator?.name.trim() || clerkFullName || "Organizer";
    const creatorEmail = creator?.email.trim() || clerkPrimaryEmail;

    if (!creatorName || !creatorEmail) {
      setError("Your organizer name and account email are required to launch this pot.");
      return;
    }

    if (category === "electricity" && !meterVerified) {
      setError("Validate the electricity meter number before creating the pot.");
      return;
    }

    if (category === "data") {
      if (!selectedDataPlan) {
        setError("Choose a data bundle before creating this pot.");
        return;
      }
      const digitsOnly = routerPhone.replace(/\D/g, "");
      if (digitsOnly.length < 10 || digitsOnly.length > 14) {
        setError("Enter a valid Nigerian phone or MiFi SIM number (e.g. 0801 234 5678).");
        return;
      }
    }

    if (category === "payout") {
      if (!bankCode) {
        setError("Select a Nigerian bank before verifying the recipient account.");
        return;
      }
      if (!bankVerified) {
        setError("Verify the recipient bank account name before creating the pot.");
        return;
      }
    }

    const elecProvider = elecProviders.find((p) => p.code === elecServiceId);
    const dataProvider = dataProviders.find((p) => p.code === dataServiceId);
    const dataPlan = selectedDataPlan;
    const bankItem = banks.find((b) => b.bank_code === bankCode);

    const payload = {
      title,
      hostelOrArea: selectedHousehold?.area || undefined,
      householdSlug: selectedHousehold?.slug || undefined,
      category,
      creatorName,
      creatorEmail,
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
              phoneNumber: routerPhone.replace(/\s+/g, ""),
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
      roommates: displayRoommates.map((r, idx) => {
        const hasAssignedIdentity =
          idx === 0 || Boolean(r.claimedByUserId || r.email.trim());
        return {
          name:
            idx === 0
              ? creatorName
              : r.name.trim() || `Open Share #${idx + 1}`,
          email: idx === 0 ? creatorEmail : r.email.trim() || undefined,
          phone: r.phone || undefined,
          claimedByUserId: idx === 0 ? undefined : r.claimedByUserId,
          isOpenSlot: !hasAssignedIdentity,
          expectedAmount:
            splitMode === "equal" ? equalShares[idx] : Number(r.customAmount),
        };
      }),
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
        router.push(`/pot/${data.slug}?created=1`);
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
          {/* Optional Persistent Household Picker */}
          {convexConfigured && userId && (
            <HouseholdSelectorBanner
              initialSlug={initialHouseholdSlug}
              selectedSlug={selectedHousehold?.slug ?? ""}
              onSelect={handleSelectHousehold}
            />
          )}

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
                  sub: "All Nigerian Discos",
                  icon: Lightning,
                },
                {
                  id: "data" as const,
                  label: "Shared Data",
                  sub: "Shared MiFi / Router",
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

            <div className="mt-5 min-w-0 space-y-2 sm:mt-6">
              <label className="block text-xs font-semibold text-[#191C1F]">
                Pot title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === "electricity"
                    ? "e.g. Shared Electricity — December"
                    : category === "data"
                      ? "e.g. Shared Wi-Fi — Monthly"
                      : "e.g. House Bills — Gas & Water"
                }
                className="rumi-input"
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#656B72]">
                  <Sparkle size={12} weight="fill" />
                  <span>Quick fill:</span>
                </span>
                {TITLE_SUGGESTIONS[category].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setTitle(suggestion)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      title === suggestion
                        ? "bg-[#191C1F] text-white"
                        : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
                    }`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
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
                  <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Electricity provider (Disco)
                      </label>
                      <SearchableSelect
                        ariaLabel="Select electricity provider"
                        options={electricityOptions}
                        value={elecServiceId}
                        onChange={(nextCode) => {
                          setElecServiceId(nextCode);
                          setMeterVerified(null);
                        }}
                        loading={loadingElecProviders}
                        placeholder="Search your Disco or city..."
                        searchPlaceholder="Search Disco or city (e.g. Lagos, IBEDC, Abuja)..."
                        emptyText="No electricity provider matched"
                        countLabel="Nigerian Discos"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Meter type
                      </label>
                      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-black/10 bg-[#F5F6F8] p-1">
                        {(
                          [
                            { id: "prepaid", label: "Prepaid", hint: "20-digit token" },
                            { id: "postpaid", label: "Postpaid", hint: "Bill settle" },
                          ] as const
                        ).map((opt) => {
                          const active = meterType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setMeterType(opt.id)}
                              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-left transition-colors ${
                                active
                                  ? "bg-[#191C1F] text-white shadow-xs"
                                  : "text-[#525860] hover:text-[#191C1F]"
                              }`}
                            >
                              <div className="text-xs font-semibold leading-tight">
                                {opt.label}
                              </div>
                              <div
                                className={`text-[10px] ${
                                  active ? "text-white/70" : "text-[#656B72]"
                                }`}
                              >
                                {opt.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Meter number
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={meterNumber}
                        onChange={(e) => {
                          setMeterNumber(e.target.value.replace(/[^\d]/g, ""));
                          setMeterVerified(null);
                        }}
                        placeholder="Enter your meter number"
                        className="rumi-input font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={validatingMeter || meterNumber.trim().length < 6}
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
                        <div className="break-words font-semibold">{meterVerified.name}</div>
                        <div className="mt-0.5 opacity-90">
                          Min amount: {formatNgn(meterVerified.minimumAmount)}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#191C1F]">
                      Total electricity purchase amount (NGN)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={meterVerified?.minimumAmount ?? 500}
                      step={1}
                      required
                      value={targetAmount === 0 ? "" : targetAmount}
                      onChange={(e) =>
                        setTargetAmount(
                          e.target.value === ""
                            ? 0
                            : Math.max(0, Number(e.target.value)),
                        )
                      }
                      className="rumi-input font-mono sm:w-64"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {ELECTRICITY_AMOUNT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTargetAmount(preset)}
                          className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                            targetAmount === preset
                              ? "bg-[#191C1F] text-white"
                              : "bg-[#F5F6F8] text-[#191C1F] hover:bg-black/10"
                          }`}
                        >
                          {formatNgn(preset)}
                        </button>
                      ))}
                    </div>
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
                  <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Network / ISP provider
                      </label>
                      {dataProviders.length > 0 && dataProviders.length <= 6 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {dataProviders.map((provider) => {
                            const active = dataServiceId === provider.code;
                            return (
                              <button
                                key={provider.code}
                                type="button"
                                onClick={() =>
                                  handleSelectDataProvider(provider.code)
                                }
                                className={`min-h-[42px] truncate rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                  active
                                    ? "border-[#191C1F] bg-[#191C1F] text-white"
                                    : "border-black/10 bg-[#F5F6F8] text-[#191C1F] hover:border-black/25"
                                }`}
                              >
                                {provider.name}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <SearchableSelect
                          ariaLabel="Select network provider"
                          options={dataProviderOptions}
                          value={dataServiceId}
                          onChange={handleSelectDataProvider}
                          loading={loadingDataProviders}
                          placeholder="Choose network provider..."
                          searchPlaceholder="Search MTN, Airtel, Glo, 9mobile..."
                          countLabel="networks"
                        />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Router / MiFi SIM phone number
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        required
                        value={routerPhone}
                        onChange={(e) =>
                          setRouterPhone(e.target.value.replace(/[^\d+\s-]/g, ""))
                        }
                        placeholder="e.g. 0801 234 5678"
                        className="rumi-input font-mono"
                      />
                      <p className="text-[11px] text-[#656B72]">
                        Enter the 11-digit Nigerian SIM or MiFi number to auto-recharge at 100%.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="block text-xs font-semibold text-[#191C1F]">
                          Select data plan{" "}
                          <span className="font-normal text-[#656B72]">
                            ({filteredDataPlans.length} of {dataPlans.length})
                          </span>
                        </label>
                        {dataPlansSource && !loadingDataPlans && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                              dataPlansSource === "novac_live"
                                ? "bg-[#E7F7EE] text-[#0B7A43]"
                                : "bg-[#FFF5DF] text-[#9A5B00]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                dataPlansSource === "novac_live"
                                  ? "bg-[#0B7A43]"
                                  : "bg-[#9A5B00]"
                              }`}
                            />
                            {dataPlansSource === "novac_live"
                              ? "Live Novac plans"
                              : "Offline catalog fallback"}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={loadingDataPlans || !dataServiceId}
                          onClick={() =>
                            setDataPlansRefreshNonce((n) => n + 1)
                          }
                          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#191C1F] transition hover:border-black/25 active:scale-[0.97] disabled:opacity-45"
                        >
                          <ArrowsClockwise
                            size={12}
                            weight="bold"
                            className={loadingDataPlans ? "animate-spin" : ""}
                          />
                          <span>
                            {loadingDataPlans ? "Syncing..." : "Refresh plans"}
                          </span>
                        </button>
                        {selectedDataPlan && (
                          <span className="rounded-full bg-[#E7F7EE] px-3 py-1 text-[11px] font-semibold text-[#0B7A43]">
                            Selected: {selectedDataPlan.databundle} ·{" "}
                            {formatNgn(selectedDataPlan.amount)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Data Plan Search & Tier Filter */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="relative flex-1">
                        <MagnifyingGlass
                          size={14}
                          weight="bold"
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#656B72]"
                        />
                        <input
                          type="text"
                          inputMode="search"
                          value={dataPlanQuery}
                          onChange={(e) => setDataPlanQuery(e.target.value)}
                          placeholder="Search bundles (e.g. 40GB, Unlimited, 5000)..."
                          className="rumi-input min-h-[38px] py-1.5 pl-9 pr-8 text-xs"
                        />
                        {dataPlanQuery && (
                          <button
                            type="button"
                            aria-label="Clear plan search"
                            onClick={() => setDataPlanQuery("")}
                            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#656B72] hover:bg-black/5 hover:text-[#191C1F]"
                          >
                            <X size={12} weight="bold" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: "all", label: "All" },
                            { id: "short", label: "Daily / Weekly" },
                            { id: "monthly", label: "Monthly" },
                            { id: "router", label: "Router / Mega" },
                          ] as const
                        ).map((tier) => (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setDataPlanTier(tier.id)}
                            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                              dataPlanTier === tier.id
                                ? "bg-[#191C1F] text-white"
                                : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
                            }`}
                          >
                            {tier.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {loadingDataPlans ? (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {[0, 1, 2, 3].map((idx) => (
                          <div
                            key={idx}
                            className="h-[58px] animate-pulse rounded-2xl bg-[#F5F6F8]"
                          />
                        ))}
                      </div>
                    ) : filteredDataPlans.length === 0 ? (
                      <div className="rounded-2xl bg-[#F5F6F8] px-4 py-6 text-center text-xs text-[#656B72]">
                        No data bundles match your filter.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setDataPlanQuery("");
                            setDataPlanTier("all");
                          }}
                          className="font-semibold text-[#0075EB] hover:underline"
                        >
                          Show all plans
                        </button>
                      </div>
                    ) : (
                      <div className="grid max-h-72 gap-2.5 overflow-y-auto overscroll-contain pr-0.5 sm:grid-cols-2">
                        {filteredDataPlans.map((plan) => {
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
                    )}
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
                  <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Recipient bank{" "}
                        <span className="font-normal text-[#656B72]">
                          (All Nigerian banks, A–Z)
                        </span>
                      </label>
                      <SearchableSelect
                        ariaLabel="Select Nigerian bank"
                        options={bankOptions}
                        value={bankCode}
                        onChange={(nextCode) => {
                          setBankCode(nextCode);
                          setBankVerified(null);
                        }}
                        loading={loadingBanks}
                        placeholder="Search any Nigerian bank..."
                        searchPlaceholder="Search bank (e.g. GTBank, OPay, Access, Kuda)..."
                        emptyText="No Nigerian bank matched your search"
                        quickPicks={POPULAR_BANK_QUICK_PICKS}
                        countLabel="Nigerian banks"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#191C1F]">
                        Total payout amount (NGN)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={100}
                        step={1}
                        required
                        value={targetAmount === 0 ? "" : targetAmount}
                        onChange={(e) =>
                          setTargetAmount(
                            e.target.value === ""
                              ? 0
                              : Math.max(0, Number(e.target.value)),
                          )
                        }
                        className="rumi-input font-mono"
                      />
                    </div>
                  </div>

                  {/* Quick Payout Amount Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {PAYOUT_AMOUNT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTargetAmount(preset)}
                        className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                          targetAmount === preset
                            ? "bg-[#191C1F] text-white"
                            : "bg-[#F5F6F8] text-[#191C1F] hover:bg-black/10"
                        }`}
                      >
                        {formatNgn(preset)}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-[#191C1F]">
                          10-digit account number (Landlord / Vendor)
                        </label>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            accountNumber.length === 10
                              ? "text-[#0B7A43]"
                              : "text-[#656B72]"
                          }`}
                        >
                          {accountNumber.length}/10
                        </span>
                      </div>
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
                      disabled={
                        verifyingBank || !bankCode || accountNumber.length !== 10
                      }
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

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#191C1F]">
                      Transfer narration{" "}
                      <span className="font-normal text-[#656B72]">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={payoutNarration}
                      onChange={(e) => setPayoutNarration(e.target.value)}
                      placeholder="e.g. Shared bill settlement"
                      className="rumi-input"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {PAYOUT_NARRATION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPayoutNarration(preset)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            payoutNarration === preset
                              ? "bg-[#191C1F] text-white"
                              : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Step 3: Split & Open Invite Slots */}
          <div className="rumi-surface p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#191C1F]">
                  3. Split &amp; invite roommates
                </h2>
                <p className="mt-0.5 text-xs text-[#656B72]">
                  Just pick how many people are splitting — no names or emails
                  needed.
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
                        onClick={() => {
                          if (mode === "custom" && splitMode === "equal") {
                            setRoommates((prev) =>
                              prev.map((r, i) => ({
                                ...r,
                                customAmount: equalShares[i] ?? r.customAmount,
                              })),
                            );
                          }
                          setSplitMode(mode);
                        }}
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

            {/* Link-First Callout & People Count Stepper */}
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#0075EB]/15 bg-[#F2F7FF] p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#191C1F] text-white">
                  <LinkSimple size={15} weight="bold" />
                </span>
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-[#191C1F]">
                    Share one link in your flat group chat
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569]">
                    Roommates open the pot link, sign in, and claim an open slot
                    with their own account when they pay.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 rounded-full border border-black/10 bg-white px-2 py-1.5 sm:justify-start">
                <span className="inline-flex items-center gap-1.5 pl-2 text-xs font-semibold text-[#656B72] sm:hidden">
                  <Users size={14} weight="bold" />
                  <span>People</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={roommates.length <= 1}
                    onClick={() => adjustRoommateCount(-1)}
                    aria-label="Decrease number of people"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition hover:bg-black/10 active:scale-95 disabled:opacity-30"
                  >
                    <Minus size={14} weight="bold" />
                  </button>
                  <span className="min-w-[4.75rem] text-center font-display text-xs font-bold text-[#191C1F]">
                    {roommates.length}{" "}
                    {roommates.length === 1 ? "person" : "people"}
                  </span>
                  <button
                    type="button"
                    disabled={roommates.length >= 25}
                    onClick={() => adjustRoommateCount(1)}
                    aria-label="Increase number of people"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#191C1F] text-white transition hover:bg-[#2C3137] active:scale-95 disabled:opacity-30"
                  >
                    <Plus size={14} weight="bold" />
                  </button>
                </div>
              </div>
            </div>

            {/* Quick-pick people count chips */}
            {!selectedHousehold && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-[#656B72]">
                  Quick split:
                </span>
                {[2, 3, 4, 5, 6].map((count) => {
                  const active = roommates.length === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setRoommateCount(count)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-[#191C1F] text-white"
                          : "bg-[#F5F6F8] text-[#525860] hover:bg-black/10 hover:text-[#191C1F]"
                      }`}
                    >
                      {count} people
                    </button>
                  );
                })}
              </div>
            )}

            {/* Split Breakdown */}
            {splitMode === "equal" && !selectedHousehold ? (
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#191C1F]/12 bg-[#F9FAFB] px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 rounded-full bg-[#191C1F] px-2.5 py-1 text-[11px] font-semibold text-white">
                      You · Organizer
                    </span>
                    <span className="truncate text-xs font-semibold text-[#191C1F]">
                      {displayRoommates[0]?.name || clerkFullName || "Your share"}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-[#191C1F]">
                    {formatNgn(equalShares[0] ?? 0)}
                  </span>
                </div>

                {roommates.length > 1 && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F6F8] px-4 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#525860]">
                          {roommates.length - 1}{" "}
                          {roommates.length - 1 === 1
                            ? "Open Invite Slot"
                            : "Open Invite Slots"}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#656B72]">
                        Roommates claim a slot automatically when they open your
                        share link.
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono text-sm font-bold text-[#191C1F]">
                      {(() => {
                        const others = equalShares.slice(1);
                        const minShare = Math.min(...others);
                        const maxShare = Math.max(...others);
                        return minShare === maxShare
                          ? formatNgn(minShare)
                          : `${formatNgn(minShare)}–${formatNgn(maxShare)}`;
                      })()}
                      <span className="block font-sans text-[10.5px] font-normal text-[#656B72]">
                        per roommate
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {displayRoommates.map((row, idx) => {
                  const isOrganizerSlot = idx === 0;
                  const slotTitle = isOrganizerSlot
                    ? row.name || clerkFullName || "Your share"
                    : row.name.trim() || `Open Slot #${idx + 1}`;

                  return (
                    <div
                      key={row.id}
                      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border p-3.5 sm:flex-nowrap sm:p-3 ${
                        isOrganizerSlot
                          ? "border-[#191C1F]/12 bg-[#F9FAFB]"
                          : "border-black/[0.06] bg-[#F5F6F8]"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            isOrganizerSlot
                              ? "bg-[#191C1F] text-white"
                              : "bg-white text-[#525860]"
                          }`}
                        >
                          {isOrganizerSlot
                            ? "You · Organizer"
                            : row.name.trim()
                              ? "Member"
                              : `Slot #${idx + 1}`}
                        </span>
                        <span className="truncate text-xs font-semibold text-[#191C1F]">
                          {slotTitle}
                        </span>
                      </div>

                      <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                        {splitMode === "equal" ? (
                          <span className="rounded-xl bg-white/85 px-3 py-1.5 font-mono text-xs font-semibold text-[#191C1F]">
                            {formatNgn(equalShares[idx] ?? 0)}
                          </span>
                        ) : (
                          <div className="relative w-full sm:w-36">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#656B72]">
                              ₦
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              required
                              aria-label={`Custom share amount for ${slotTitle}`}
                              value={row.customAmount === 0 ? "" : row.customAmount}
                              onChange={(e) =>
                                updateRoommate(
                                  row.id,
                                  "customAmount",
                                  e.target.value === ""
                                    ? 0
                                    : Math.max(0, Number(e.target.value)),
                                )
                              }
                              className="min-h-[42px] w-full rounded-xl border border-black/10 bg-white py-2 pl-7 pr-3 font-mono text-sm text-[#191C1F] outline-none focus:border-[#191C1F] sm:min-h-0 sm:text-xs"
                            />
                          </div>
                        )}

                        {!isOrganizerSlot && (
                          <button
                            type="button"
                            disabled={roommates.length <= 1}
                            onClick={() => removeRoommate(row.id)}
                            aria-label={`Remove share slot ${idx + 1}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#656B72] transition hover:bg-[#FDECEC] hover:text-[#B42318] disabled:opacity-30"
                          >
                            <Trash size={15} weight="bold" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {(splitMode === "custom" || selectedHousehold) && (
                  <button
                    type="button"
                    disabled={roommates.length >= 25}
                    onClick={addRoommate}
                    className="rumi-pill-outline min-h-[38px] px-4 py-2 text-xs disabled:opacity-40"
                  >
                    <Plus size={14} weight="bold" />
                    <span>Add Open Slot</span>
                  </button>
                )}

                {splitMode === "custom" && customDiff !== 0 && (
                  <button
                    type="button"
                    onClick={autoBalanceCustomShares}
                    className="rumi-pill-outline min-h-[38px] px-3.5 py-2 text-xs text-[#0075EB]"
                  >
                    <span>Auto-balance equally</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#656B72]">
                {splitMode === "custom" && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                      customDiff === 0
                        ? "bg-[#E7F7EE] text-[#0B7A43]"
                        : "bg-[#FFF5DF] text-[#9A5B00]"
                    }`}
                  >
                    {customDiff === 0
                      ? "Balanced"
                      : customDiff > 0
                        ? `${formatNgn(customDiff)} left`
                        : `Over by ${formatNgn(Math.abs(customDiff))}`}
                  </span>
                )}
                <span>
                  Total:{" "}
                  <span className="font-bold text-[#191C1F]">
                    {formatNgn(splitMode === "equal" ? targetAmount : customSum)}
                  </span>{" "}
                  / {formatNgn(targetAmount)}
                </span>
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
