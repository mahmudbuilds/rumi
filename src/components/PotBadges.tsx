"use client";

import { Bank, Lightning, WifiHigh } from "@phosphor-icons/react";

export function CategoryPill({
  category,
}: {
  category: "electricity" | "data" | "payout";
}) {
  if (category === "electricity") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3FF] px-3 py-1 text-[11px] font-semibold text-[#0075EB]">
        <Lightning size={12} weight="fill" />
        <span>Electricity</span>
      </span>
    );
  }
  if (category === "data") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5DF] px-3 py-1 text-[11px] font-semibold text-[#9A5B00]">
        <WifiHigh size={12} weight="bold" />
        <span>Shared Data</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F7EE] px-3 py-1 text-[11px] font-semibold text-[#0B7A43]">
      <Bank size={12} weight="bold" />
      <span>House Bills</span>
    </span>
  );
}

export function StatusPill({
  status,
  archived,
}: {
  status: string;
  archived?: boolean;
}) {
  if (archived) {
    return (
      <span className="rounded-full bg-[#EFEFF1] px-3 py-1 text-[11px] font-semibold text-[#525860]">
        Archived
      </span>
    );
  }

  const styles: Record<string, string> = {
    collecting: "bg-[#F5F6F8] text-[#191C1F]",
    fulfilling: "bg-[#E8F3FF] text-[#0075EB]",
    fulfilled: "bg-[#E7F7EE] text-[#0B7A43]",
    refunding: "bg-[#FDECEC] text-[#B42318]",
    refunded: "bg-[#FDECEC] text-[#B42318]",
    failed: "bg-[#FDECEC] text-[#B42318]",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
        styles[status] ?? "bg-[#F5F6F8] text-[#525860]"
      }`}
    >
      {status}
    </span>
  );
}
