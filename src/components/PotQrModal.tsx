"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Copy,
  DownloadSimple,
  QrCode,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { formatNgn } from "@/lib/format";
import { copyTextSafely } from "@/lib/clipboard";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export function PotQrModal({
  open,
  onClose,
  shareUrl,
  potTitle,
  potSlug,
  targetAmount,
  whatsappHref,
  heading = "Scan to join pot",
  subheading = "Roommates can scan to claim & pay",
  metaLabel,
}: {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  potTitle: string;
  potSlug: string;
  targetAmount?: number;
  whatsappHref: string;
  heading?: string;
  subheading?: string;
  metaLabel?: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !shareUrl) return;
    let cancelled = false;

    QRCode.toDataURL(shareUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: "H",
      color: {
        dark: "#191C1F",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError("Could not generate QR code for this pot link.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, shareUrl]);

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

  const handleCopy = async () => {
    const ok = await copyTextSafely(shareUrl);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `rumi-${potSlug}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Pot invite QR code"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="w-full max-w-sm overflow-hidden rounded-[26px] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#191C1F] text-white">
                  <QrCode size={18} weight="bold" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-[#191C1F]">
                    {heading}
                  </h2>
                  <p className="truncate text-xs text-[#656B72]">
                    {subheading}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close QR code modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition hover:bg-black/10"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-[22px] border border-black/[0.06] bg-[#F5F6F8] p-5">
              <div className="flex h-56 w-56 items-center justify-center overflow-hidden rounded-2xl bg-white p-3 shadow-sm">
                {qrError ? (
                  <p className="px-3 text-center text-xs text-[#B42318]">
                    {qrError}
                  </p>
                ) : qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${potTitle}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="h-full w-full animate-pulse rounded-xl bg-[#F5F6F8]" />
                )}
              </div>

              <div className="mt-3.5 text-center">
                <div className="font-display text-sm font-bold text-[#191C1F]">
                  {potTitle}
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[#525860]">
                  {metaLabel ??
                    (targetAmount !== undefined
                      ? `Target: ${formatNgn(targetAmount)}`
                      : "")}
                </div>
              </div>

              <div className="mt-2.5 w-full truncate rounded-xl bg-white px-3 py-2 text-center font-mono text-[11px] text-[#656B72]">
                {shareUrl}
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownload}
                className="rumi-pill-dark w-full px-5 py-3 text-xs disabled:opacity-40"
              >
                <DownloadSimple size={15} weight="bold" />
                <span>Download QR Code (PNG)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="rumi-pill-outline min-h-[42px] px-3 py-2 text-xs"
                >
                  {copied ? (
                    <Check size={14} weight="bold" className="text-[#0B7A43]" />
                  ) : (
                    <Copy size={14} weight="bold" />
                  )}
                  <span>{copied ? "Copied" : "Copy Link"}</span>
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rumi-pill-outline min-h-[42px] px-3 py-2 text-xs"
                >
                  <WhatsappLogo size={15} weight="fill" className="text-[#0B7A43]" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
