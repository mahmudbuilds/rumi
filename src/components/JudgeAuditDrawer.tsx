"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import {
  Check,
  Copy,
  ShieldCheck,
  TerminalWindow,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatRelativeTime } from "@/lib/format";

const SANDBOX_FIELDS = [
  { label: "Test Card", value: "5555555555554444" },
  { label: "Expiry", value: "12/30" },
  { label: "CVV", value: "123" },
  { label: "Card PIN", value: "1234" },
  { label: "OTP", value: "123456" },
  { label: "Decline Card", value: "1234567898765432" },
];

export function JudgeAuditDrawer({
  open,
  onClose,
  novacMode,
}: {
  open: boolean;
  onClose: () => void;
  novacMode: "test" | "live" | "unconfigured";
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const logs = useQuery(api.audit.listRecent, { limit: 35 });

  if (!open) return null;

  const handleCopy = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#EAEAEA] bg-[#FFFFFF]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <TerminalWindow size={18} weight="bold" className="text-[#111111]" />
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-[#111111]">
                Novac API Audit &amp; Sandbox Drawer
              </h2>
              <p className="text-xs text-[#787774]">
                Live Convex stream of server-verified Novac calls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#EAEAEA] text-[#111111] transition hover:bg-[#F7F6F3]"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {/* Sandbox Credentials Helper */}
        <div className="border-b border-[#EAEAEA] bg-[#FBFBFA] px-6 py-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Novac Sandbox Test Credentials
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
                novacMode === "live"
                  ? "bg-[#EDF3EC] text-[#346538]"
                  : novacMode === "test"
                    ? "bg-[#E1F3FE] text-[#1F6C9F]"
                    : "bg-[#FBF3DB] text-[#956400]"
              }`}
            >
              {novacMode === "live"
                ? "Live Keys Active"
                : novacMode === "test"
                  ? "Sandbox Keys Active"
                  : "Keys Not Set in .env.local"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SANDBOX_FIELDS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleCopy(item.label, item.value)}
                className="flex items-center justify-between rounded-md border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-left transition hover:border-[#D4D4D0]"
              >
                <div>
                  <div className="text-[10px] uppercase tracking-[0.05em] text-[#787774]">
                    {item.label}
                  </div>
                  <div className="font-mono text-xs font-medium text-[#111111]">
                    {item.value}
                  </div>
                </div>
                {copiedKey === item.label ? (
                  <Check size={14} weight="bold" className="text-[#346538]" />
                ) : (
                  <Copy size={14} weight="bold" className="text-[#787774]" />
                )}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2 rounded-md border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-2 text-[11px] text-[#787774]">
            <ShieldCheck
              size={14}
              weight="bold"
              className="shrink-0 text-[#346538]"
            />
            <span>
              Webhook endpoint{" "}
              <code className="font-mono text-[#111111]">
                /api/webhooks/novac
              </code>{" "}
              enforces Novac IP{" "}
              <code className="font-mono text-[#111111]">18.233.137.110</code> +
              server-side Verify API.
            </span>
          </div>
        </div>

        {/* Live Audit Stream */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Real-Time Event Log ({logs?.length ?? 0})
            </span>
            <span className="font-mono text-[11px] text-[#787774]">
              Convex live query
            </span>
          </div>

          {!logs ? (
            <div className="py-10 text-center text-xs text-[#787774]">
              Connecting to Convex audit stream...
            </div>
          ) : logs.length === 0 ? (
            <div className="rounded-lg border border-[#EAEAEA] p-6 text-center text-xs text-[#787774]">
              No Novac API events yet. Validate a meter, create a pot, or
              initiate a checkout to see live verified events appear here.
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((entry) => (
                <div
                  key={entry._id}
                  className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
                        entry.status === "success"
                          ? "bg-[#EDF3EC] text-[#346538]"
                          : entry.status === "pending"
                            ? "bg-[#FBF3DB] text-[#956400]"
                            : "bg-[#FDEBEC] text-[#9F2F2D]"
                      }`}
                    >
                      {entry.eventType.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[11px] text-[#787774]">
                      {formatRelativeTime(entry.createdAt)}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] font-medium text-[#111111]">
                    {entry.endpoint}
                  </div>
                  <p className="mt-1 text-xs text-[#787774]">{entry.summary}</p>
                  {entry.reference && (
                    <div className="mt-1.5 font-mono text-[10px] text-[#787774]">
                      REF: <span className="text-[#111111]">{entry.reference}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
