"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Copy,
  ShieldCheck,
  TerminalWindow,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatRelativeTime } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const SANDBOX_FIELDS = [
  { label: "Test Card", value: "5555555555554444" },
  { label: "Expiry", value: "12/30" },
  { label: "CVV", value: "123" },
  { label: "Card PIN", value: "1234" },
  { label: "OTP", value: "123456" },
  { label: "Decline Card", value: "1234567898765432" },
];

function AuditEventLogStream() {
  const logs = useQuery(api.audit.listRecent, { limit: 35 });

  return (
    <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-display text-xs font-bold text-[#191C1F]">
          Real-Time Event Log ({logs?.length ?? 0})
        </span>
        <span className="font-mono text-[11px] text-[#656B72]">
          Convex live query
        </span>
      </div>

      {!logs ? (
        <div className="py-10 text-center text-xs text-[#656B72]">
          Connecting to Convex audit stream...
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-2xl bg-[#F5F6F8] p-5 text-center text-xs text-[#656B72] sm:p-6">
          No Novac API events yet. Validate a meter, create a pot, or
          initiate a checkout to see live verified events here.
        </div>
      ) : (
        <div className="space-y-2.5">
          {logs.map((entry) => (
            <div key={entry._id} className="rounded-2xl bg-[#F5F6F8] p-3.5 sm:p-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    entry.status === "success"
                      ? "bg-[#E7F7EE] text-[#0B7A43]"
                      : entry.status === "pending"
                        ? "bg-[#FFF5DF] text-[#9A5B00]"
                        : "bg-[#FDECEC] text-[#B42318]"
                  }`}
                >
                  {entry.eventType.replace(/_/g, " ")}
                </span>
                <span className="font-mono text-[11px] text-[#656B72]">
                  {formatRelativeTime(entry.createdAt)}
                </span>
              </div>
              <div className="break-all font-mono text-xs font-semibold text-[#191C1F]">
                {entry.endpoint}
              </div>
              <p className="mt-1 break-words text-xs text-[#525860] [overflow-wrap:anywhere]">
                {entry.summary}
              </p>
              {entry.reference && (
                <div className="mt-1.5 break-all font-mono text-[11px] text-[#656B72]">
                  REF:{" "}
                  <span className="font-semibold text-[#191C1F]">
                    {entry.reference}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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
  const convexConfigured = useConvexConfigured();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const handleCopy = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Novac API Audit and Sandbox"
          className="fixed inset-0 z-50 flex justify-end"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            onClick={onClose}
            className="absolute inset-0 bg-black/45 backdrop-blur-xs"
          />

          {/* Sliding Drawer Panel */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: "0%" }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex h-[100dvh] w-full max-w-lg flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-[#191C1F] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-4 py-4 sm:px-6 sm:py-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#191C1F] text-white">
                  <TerminalWindow size={18} weight="bold" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-[#191C1F]">
                    Novac API Audit &amp; Sandbox
                  </h2>
                  <p className="truncate text-xs text-[#656B72]">
                    Live Convex stream of server-verified Novac calls
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition-[background-color,transform] duration-150 active:scale-[0.94] [@media(hover:hover)]:hover:bg-black/10"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="border-b border-black/[0.06] bg-[#F5F6F8] px-4 py-4 sm:px-6 sm:py-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-xs font-bold text-[#191C1F]">
                  Novac Sandbox Test Credentials
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    novacMode === "live"
                      ? "bg-[#E7F7EE] text-[#0B7A43]"
                      : novacMode === "test"
                        ? "bg-[#E8F3FF] text-[#0075EB]"
                        : "bg-[#FFF5DF] text-[#9A5B00]"
                  }`}
                >
                  {novacMode === "live"
                    ? "Live Keys Active"
                    : novacMode === "test"
                      ? "Sandbox Keys Active"
                      : "Keys Not Set"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                {SANDBOX_FIELDS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleCopy(item.label, item.value)}
                    className="flex min-h-[48px] min-w-0 items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-white px-3.5 py-2.5 text-left transition-[border-color,transform] duration-150 active:scale-[0.98] [@media(hover:hover)]:hover:border-black/25"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-[#656B72]">
                        {item.label}
                      </div>
                      <div className="truncate font-mono text-xs font-semibold text-[#191C1F]">
                        {item.value}
                      </div>
                    </div>
                    {copiedKey === item.label ? (
                      <Check
                        size={14}
                        weight="bold"
                        className="shrink-0 text-[#0B7A43]"
                      />
                    ) : (
                      <Copy
                        size={14}
                        weight="bold"
                        className="shrink-0 text-[#656B72]"
                      />
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-[#525860]">
                <ShieldCheck
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[#0B7A43]"
                />
                <span className="min-w-0 break-words">
                  Webhook{" "}
                  <code className="font-mono font-semibold text-[#191C1F]">
                    /api/webhooks/novac
                  </code>{" "}
                  enforces IP{" "}
                  <code className="font-mono font-semibold text-[#191C1F]">
                    18.233.137.110
                  </code>{" "}
                  + Verify API.
                </span>
              </div>
            </div>

            {convexConfigured ? (
              <AuditEventLogStream />
            ) : (
              <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-display text-xs font-bold text-[#191C1F]">
                    Real-Time Event Log (0)
                  </span>
                  <span className="font-mono text-[11px] text-[#656B72]">
                    Convex offline
                  </span>
                </div>
                <div className="rounded-2xl bg-[#F5F6F8] p-5 text-center text-xs text-[#656B72] sm:p-6">
                  Convex is not configured yet. Set{" "}
                  <code className="font-mono font-semibold text-[#191C1F]">
                    NEXT_PUBLIC_CONVEX_URL
                  </code>{" "}
                  to stream live Novac API events.
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
