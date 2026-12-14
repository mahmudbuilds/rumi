"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import {
  Check,
  Copy,
  CreditCard,
  ShieldCheck,
  TerminalWindow,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatRelativeTime } from "@/lib/format";

interface NovacStatusInfo {
  configured: boolean;
  hasPublicKey: boolean;
  hasSecretKey: boolean;
  mode: "test" | "live" | "unconfigured";
  convexConnected: boolean;
}

export function JudgeSandboxDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const logs = useQuery(api.audit.listRecent, { limit: 25 });
  const [status, setStatus] = useState<NovacStatusInfo | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/novac/status")
      .then((r) => r.json())
      .then((d: NovacStatusInfo) => setStatus(d))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const copyValue = (key: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#EAEAEA] bg-[#FFFFFF]">
        <div className="flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <TerminalWindow weight="bold" className="h-5 w-5 text-[#111111]" />
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">
                Novac Sandbox &amp; Live Audit
              </h2>
              <p className="text-xs text-[#787774]">
                Real-time Convex stream of server-verified Novac API calls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EAEAEA] text-[#111111] hover:bg-[#F7F6F3]"
            aria-label="Close drawer"
          >
            <X weight="bold" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Connection Status */}
          <section className="rounded-[8px] border border-[#EAEAEA] bg-[#F9F9F8] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-[0.06em] text-[#787774]">
                Integration Health
              </span>
              {status?.configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#346538]">
                  <ShieldCheck weight="fill" className="h-3.5 w-3.5" />
                  Novac {status.mode} ready
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DB] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#956400]">
                  <WarningCircle weight="fill" className="h-3.5 w-3.5" />
                  Add Novac test keys
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#787774]">
              {status?.configured
                ? "Server-side verification (GET /api/v1/checkout/{ref}/verify), webhook IP guard (18.233.137.110), Bills API, Virtual Accounts, and Refunds are active."
                : "Drop NOVAC_PUBLIC_KEY (nc_testpk_*) and NOVAC_SECRET_KEY (nc_testsk_*) into rumi/.env.local and restart the dev server to launch live Novac Checkout."}
            </p>
          </section>

          {/* Novac Test Card Helper */}
          <section className="rounded-[8px] border border-[#EAEAEA] bg-[#FFFFFF] p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-[#787774]">
              <CreditCard weight="bold" className="h-4 w-4 text-[#111111]" />
              Novac Sandbox Test Card (For Judges)
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {[
                { label: "Success Card", value: "5555555555554444" },
                { label: "Expiry / CVV", value: "12/30 • 123" },
                { label: "Card PIN", value: "1234" },
                { label: "OTP Code", value: "123456" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    copyValue(
                      item.label,
                      item.value.includes("•") ? "1230" : item.value,
                    )
                  }
                  className="flex items-center justify-between rounded-[6px] border border-[#EAEAEA] bg-[#F7F6F3] px-3 py-2 text-left hover:border-[#D6D5D0]"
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
                    <Check weight="bold" className="h-3.5 w-3.5 text-[#346538]" />
                  ) : (
                    <Copy weight="bold" className="h-3.5 w-3.5 text-[#787774]" />
                  )}
                </button>
              ))}
            </div>
          </section>

          {/* Live Audit Stream */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-[0.06em] text-[#787774]">
                Live API &amp; Webhook Stream
              </span>
              <span className="font-mono text-[11px] text-[#787774]">
                {logs ? `${logs.length} events` : "Connecting..."}
              </span>
            </div>

            <div className="space-y-2.5">
              {logs && logs.length === 0 && (
                <div className="rounded-[8px] border border-[#EAEAEA] p-4 text-xs text-[#787774]">
                  No Novac events recorded yet. Validate a meter, verify a bank
                  account, or initiate a roommate payment to watch events stream
                  here in real time.
                </div>
              )}
              {logs?.map((log) => (
                <div
                  key={log._id}
                  className="rounded-[8px] border border-[#EAEAEA] bg-[#FFFFFF] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.05em] ${
                        log.status === "success"
                          ? "bg-[#EDF3EC] text-[#346538]"
                          : log.status === "pending"
                            ? "bg-[#FBF3DB] text-[#956400]"
                            : "bg-[#FDEBEC] text-[#9F2F2D]"
                      }`}
                    >
                      {log.eventType.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[11px] text-[#787774]">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#111111] break-all">
                    {log.endpoint}
                  </div>
                  <p className="mt-1 text-xs text-[#2F3437]">{log.summary}</p>
                  {log.reference && (
                    <div className="mt-1.5 font-mono text-[10px] text-[#787774]">
                      Ref: {log.reference}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
