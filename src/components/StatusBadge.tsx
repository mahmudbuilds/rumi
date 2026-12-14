"use client";

import {
  Bank,
  CheckCircle,
  Lightning,
  WifiHigh,
} from "@phosphor-icons/react";

export function PotStatusBadge({
  status,
}: {
  status:
    | "collecting"
    | "fulfilling"
    | "fulfilled"
    | "refunding"
    | "refunded"
    | "failed";
}) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    collecting: { bg: "bg-[#FBF3DB]", text: "text-[#956400]", label: "Collecting" },
    fulfilling: { bg: "bg-[#E1F3FE]", text: "text-[#1F6C9F]", label: "Purchasing" },
    fulfilled: { bg: "bg-[#EDF3EC]", text: "text-[#346538]", label: "Fulfilled" },
    refunding: { bg: "bg-[#FBF3DB]", text: "text-[#956400]", label: "Refunding" },
    refunded: { bg: "bg-[#FDEBEC]", text: "text-[#9F2F2D]", label: "Refunded" },
    failed: { bg: "bg-[#FDEBEC]", text: "text-[#9F2F2D]", label: "Action Needed" },
  };
  const style = map[status] ?? map.collecting;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] ${style.bg} ${style.text}`}
    >
      {status === "fulfilled" && <CheckCircle weight="fill" className="h-3 w-3" />}
      {style.label}
    </span>
  );
}

export function CategoryBadge({
  category,
}: {
  category: "electricity" | "data" | "payout";
}) {
  if (category === "electricity") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DB] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#956400]">
        <Lightning weight="fill" className="h-3 w-3" />
        Electricity
      </span>
    );
  }
  if (category === "data") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E1F3FE] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#1F6C9F]">
        <WifiHigh weight="bold" className="h-3 w-3" />
        Shared Data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#346538]">
      <Bank weight="bold" className="h-3 w-3" />
      Bank Payout
    </span>
  );
}

export function ContributionStatusBadge({
  status,
}: {
  status: "unpaid" | "initiated" | "paid" | "refunded" | "failed";
}) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    unpaid: { bg: "bg-[#F7F6F3]", text: "text-[#787774]", label: "Unpaid" },
    initiated: { bg: "bg-[#FBF3DB]", text: "text-[#956400]", label: "Pending Verify" },
    paid: { bg: "bg-[#EDF3EC]", text: "text-[#346538]", label: "Verified Paid" },
    refunded: { bg: "bg-[#FDEBEC]", text: "text-[#9F2F2D]", label: "Refunded" },
    failed: { bg: "bg-[#FDEBEC]", text: "text-[#9F2F2D]", label: "Failed" },
  };
  const style = map[status] ?? map.unpaid;
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.05em] ${style.bg} ${style.text}`}
    >
      {style.label}
    </span>
  );
}
