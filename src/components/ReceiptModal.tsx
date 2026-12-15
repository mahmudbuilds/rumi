"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  Printer,
  Receipt,
  ShieldCheck,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { formatNgn, formatReceiptDateTime } from "@/lib/format";
import { copyTextSafely } from "@/lib/clipboard";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export interface ReceiptLineItem {
  label: string;
  value: string;
  mono?: boolean;
}

export interface ReceiptData {
  kind: "contribution" | "settlement";
  receiptNumber: string;
  title: string;
  subtitle: string;
  amount: number;
  statusLabel: string;
  timestamp: number;
  householdName?: string;
  token?: string;
  units?: string;
  details: ReceiptLineItem[];
  contributors?: Array<{
    name: string;
    amount: number;
    channel?: string;
    reference?: string;
  }>;
  shareUrl: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderReceiptToPng(receipt: ReceiptData): string | null {
  const width = 920;
  const detailsHeight = receipt.details.length * 52;
  const tokenHeight = receipt.token ? 120 : 0;
  const contribHeight =
    receipt.contributors && receipt.contributors.length > 0
      ? 68 + receipt.contributors.length * 42
      : 0;
  const height = 430 + tokenHeight + detailsHeight + contribHeight + 90;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Background
  ctx.fillStyle = "#F5F6F8";
  ctx.fillRect(0, 0, width, height);

  // Outer card
  const pad = 40;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 32);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(25, 28, 31, 0.08)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Dark header strip
  const headerH = 260;
  drawRoundedRect(ctx, pad, pad, cardW, headerH, 32);
  ctx.fillStyle = "#191C1F";
  ctx.fill();
  ctx.fillRect(pad, pad + headerH - 32, cardW, 32);

  // Brand + badge
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 32px 'Plus Jakarta Sans', -apple-system, sans-serif";
  ctx.fillText("rumi", pad + 40, pad + 62);

  const badgeText = receipt.statusLabel.toUpperCase();
  ctx.font = "700 16px 'Plus Jakarta Sans', -apple-system, sans-serif";
  const badgeW = ctx.measureText(badgeText).width + 34;
  drawRoundedRect(ctx, pad + cardW - 40 - badgeW, pad + 34, badgeW, 36, 18);
  ctx.fillStyle = "rgba(16, 185, 129, 0.22)";
  ctx.fill();
  ctx.fillStyle = "#6EE7B7";
  ctx.fillText(badgeText, pad + cardW - 40 - badgeW + 17, pad + 58);

  // Amount & Title
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.font = "500 18px -apple-system, sans-serif";
  ctx.fillText(
    receipt.kind === "settlement"
      ? "OFFICIAL SETTLEMENT RECEIPT"
      : "VERIFIED PAYMENT RECEIPT",
    pad + 40,
    pad + 114,
  );

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 54px 'Plus Jakarta Sans', -apple-system, sans-serif";
  ctx.fillText(formatNgn(receipt.amount), pad + 40, pad + 176);

  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.font = "600 20px -apple-system, sans-serif";
  ctx.fillText(receipt.title.slice(0, 56), pad + 40, pad + 216);

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = "400 16px -apple-system, sans-serif";
  ctx.fillText(
    `${formatReceiptDateTime(receipt.timestamp)}${receipt.householdName ? `  ·  ${receipt.householdName}` : ""}`,
    pad + 40,
    pad + 242,
  );

  let y = pad + headerH + 34;

  // Token Box if electricity token exists
  if (receipt.token) {
    drawRoundedRect(ctx, pad + 40, y, cardW - 80, 96, 20);
    ctx.fillStyle = "#E7F7EE";
    ctx.fill();
    ctx.fillStyle = "#0B7A43";
    ctx.font = "600 16px -apple-system, sans-serif";
    ctx.fillText(
      `PREPAID METER TOKEN${receipt.units ? ` · ${receipt.units}` : ""}`,
      pad + 64,
      y + 34,
    );
    ctx.fillStyle = "#191C1F";
    ctx.font = "700 30px monospace";
    ctx.fillText(receipt.token, pad + 64, y + 74);
    y += 120;
  }

  // Detail Rows
  for (const row of receipt.details) {
    ctx.fillStyle = "#656B72";
    ctx.font = "500 17px -apple-system, sans-serif";
    ctx.fillText(row.label, pad + 40, y + 26);

    ctx.fillStyle = "#191C1F";
    ctx.font = row.mono
      ? "600 17px monospace"
      : "600 17px -apple-system, sans-serif";
    const valStr = row.value.length > 42 ? `${row.value.slice(0, 40)}…` : row.value;
    const valWidth = ctx.measureText(valStr).width;
    ctx.fillText(valStr, pad + cardW - 40 - valWidth, y + 26);

    ctx.strokeStyle = "rgba(25, 28, 31, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + 40, y + 44);
    ctx.lineTo(pad + cardW - 40, y + 44);
    ctx.stroke();

    y += 52;
  }

  // Contributors Breakdown for Settlement Receipt
  if (receipt.contributors && receipt.contributors.length > 0) {
    y += 16;
    ctx.fillStyle = "#191C1F";
    ctx.font = "700 18px 'Plus Jakarta Sans', -apple-system, sans-serif";
    ctx.fillText("VERIFIED CONTRIBUTIONS", pad + 40, y + 20);
    y += 42;

    for (const c of receipt.contributors) {
      drawRoundedRect(ctx, pad + 40, y, cardW - 80, 34, 10);
      ctx.fillStyle = "#F5F6F8";
      ctx.fill();

      ctx.fillStyle = "#191C1F";
      ctx.font = "600 16px -apple-system, sans-serif";
      ctx.fillText(
        `${c.name}${c.channel ? ` (${c.channel})` : ""}`,
        pad + 54,
        y + 23,
      );

      const amt = formatNgn(c.amount);
      ctx.font = "700 16px monospace";
      const amtW = ctx.measureText(amt).width;
      ctx.fillText(amt, pad + cardW - 54 - amtW, y + 23);
      y += 42;
    }
  }

  // Footer verification stamp
  y += 26;
  ctx.fillStyle = "#656B72";
  ctx.font = "500 15px -apple-system, sans-serif";
  ctx.fillText(
    "Verified server-side via Novac Payment Gateway · Share expenses, not financial stress.",
    pad + 40,
    y + 16,
  );
  ctx.font = "500 14px monospace";
  ctx.fillText(`RECEIPT #${receipt.receiptNumber}`, pad + 40, y + 42);

  return canvas.toDataURL("image/png");
}

export function ReceiptModal({
  receipt,
  onClose,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [receipt, onClose]);

  const handleDownloadPng = () => {
    if (!receipt) return;
    const dataUrl = renderReceiptToPng(receipt);
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `rumi-receipt-${receipt.receiptNumber.toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const receiptText = receipt
    ? [
        `rumi Digital Receipt (${receipt.statusLabel})`,
        `Bill: ${receipt.title}`,
        `Amount: ${formatNgn(receipt.amount)}`,
        receipt.token
          ? `Meter Token: ${receipt.token}${receipt.units ? ` (${receipt.units})` : ""}`
          : null,
        ...receipt.details.map((d) => `${d.label}: ${d.value}`),
        `Date: ${formatReceiptDateTime(receipt.timestamp)}`,
        `Link: ${receipt.shareUrl}`,
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const handleCopyText = async () => {
    if (!receiptText) return;
    const ok = await copyTextSafely(receiptText);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <AnimatePresence>
      {receipt && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Digital payment receipt"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="rumi-receipt-backdrop fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/55 p-3 backdrop-blur-xs sm:items-center sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="rumi-printable-receipt my-auto w-full max-w-lg overflow-hidden rounded-[26px] bg-white shadow-2xl"
          >
            {/* Dark Receipt Header */}
            <div className="bg-[#191C1F] p-5 text-white sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/12">
                    <Receipt size={16} weight="fill" />
                  </span>
                  <span className="font-display text-lg font-bold tracking-[-0.03em]">
                    rumi
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle size={12} weight="fill" />
                    <span>{receipt.statusLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close receipt"
                    className="rumi-no-print flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                  >
                    <X size={15} weight="bold" />
                  </button>
                </div>
              </div>

              <div className="mt-5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                  {receipt.kind === "settlement"
                    ? "Official Settlement Receipt"
                    : "Verified Payment Receipt"}
                </div>
                <div className="font-display tabular-nums mt-1 text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
                  {formatNgn(receipt.amount)}
                </div>
                <div className="mt-1 text-sm font-semibold text-white/90">
                  {receipt.title}
                </div>
                <div className="mt-0.5 text-xs text-white/60">
                  {receipt.subtitle}
                  {receipt.householdName ? ` · ${receipt.householdName}` : ""}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="max-h-[60vh] overflow-y-auto p-5 print:max-h-none print:overflow-visible sm:p-6">
              {receipt.token && (
                <div className="mb-4 rounded-2xl border border-[#0B7A43]/20 bg-[#E7F7EE] p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0B7A43]">
                    Prepaid Electricity Token
                    {receipt.units ? ` · ${receipt.units}` : ""}
                  </div>
                  <div className="mt-1 break-all font-mono text-lg font-bold tracking-wider text-[#191C1F]">
                    {receipt.token}
                  </div>
                </div>
              )}

              <div className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.06] bg-[#FAFAFB] px-4">
                {receipt.details.map((row) => (
                  <div
                    key={row.label}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                  >
                    <span className="text-[#656B72]">{row.label}</span>
                    <span
                      className={`max-w-[65%] break-all text-right font-semibold text-[#191C1F] ${
                        row.mono ? "font-mono text-[11px]" : ""
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                  <span className="text-[#656B72]">Timestamp</span>
                  <span className="font-semibold text-[#191C1F]">
                    {formatReceiptDateTime(receipt.timestamp)}
                  </span>
                </div>
              </div>

              {receipt.contributors && receipt.contributors.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-xs font-bold text-[#191C1F]">
                    Verified Roommate Shares ({receipt.contributors.length})
                  </div>
                  <div className="space-y-1.5">
                    {receipt.contributors.map((c, i) => (
                      <div
                        key={`${c.name}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F6F8] px-3.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#191C1F]">
                            {c.name}
                          </span>
                          {c.channel && (
                            <span className="ml-1.5 text-[#656B72]">
                              ({c.channel})
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-[#191C1F]">
                          {formatNgn(c.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#F5F6F8] px-3.5 py-2.5 text-[11px] text-[#525860]">
                <ShieldCheck
                  size={16}
                  weight="fill"
                  className="shrink-0 text-[#0B7A43]"
                />
                <span>
                  Verified server-side via Novac Payment Gateway · Receipt #
                  <span className="font-mono font-semibold text-[#191C1F]">
                    {receipt.receiptNumber}
                  </span>
                </span>
              </div>

              {/* Export & Share Actions */}
              <div className="rumi-no-print mt-5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="rumi-pill-dark min-h-[42px] px-4 py-2.5 text-xs"
                  >
                    <DownloadSimple size={15} weight="bold" />
                    <span>Download PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="rumi-pill-outline min-h-[42px] px-4 py-2.5 text-xs"
                  >
                    <Printer size={15} weight="bold" />
                    <span>Print / PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="rumi-pill-outline min-h-[40px] px-3 py-2 text-xs"
                  >
                    {copied ? (
                      <Check size={14} weight="bold" className="text-[#0B7A43]" />
                    ) : (
                      <Copy size={14} weight="bold" />
                    )}
                    <span>{copied ? "Copied" : "Copy Details"}</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(receiptText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rumi-pill-outline min-h-[40px] px-3 py-2 text-xs"
                  >
                    <WhatsappLogo
                      size={15}
                      weight="fill"
                      className="text-[#0B7A43]"
                    />
                    <span>Share WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
