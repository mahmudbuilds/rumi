"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BellRinging,
  Check,
  CheckCircle,
  Copy,
  PaperPlaneRight,
  WarningCircle,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import type { Id } from "../../convex/_generated/dataModel";
import { formatNgn } from "@/lib/format";
import { copyTextSafely } from "@/lib/clipboard";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export interface ReminderTarget {
  _id: Id<"contributions">;
  roommateName: string;
  expectedAmount: number;
  roommateEmail?: string;
  roommatePhone?: string;
}

export function ReminderModal({
  open,
  onClose,
  potSlug,
  potTitle,
  collectedAmount,
  targetAmount,
  shareUrl,
  targets,
  remindAll,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  potSlug: string;
  potTitle: string;
  collectedAmount: number;
  targetAmount: number;
  shareUrl: string;
  targets: ReminderTarget[];
  remindAll: boolean;
  onSuccess: (summary: string) => void;
}) {
  const defaultMessage = useMemo(() => {
    if (targets.length === 0) return "";
    if (!remindAll && targets.length === 1) {
      const t = targets[0];
      return `Hi ${t.roommateName}, friendly reminder to clear your ${formatNgn(t.expectedAmount)} share for "${potTitle}" on rumi so we can settle it right away: ${shareUrl}`;
    }
    const list = targets
      .map((t) => `${t.roommateName} (${formatNgn(t.expectedAmount)})`)
      .join(", ");
    return `Friendly reminder for "${potTitle}" (${formatNgn(collectedAmount)} / ${formatNgn(targetAmount)} funded). Outstanding shares: ${list}. Pay securely via Novac here: ${shareUrl}`;
  }, [targets, remindAll, potTitle, collectedAmount, targetAmount, shareUrl]);

  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const [sendingChannel, setSendingChannel] = useState<
    "in_app" | "whatsapp" | "copy" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedDone, setCopiedDone] = useState(false);

  const message = draftMessage ?? defaultMessage;

  const handleClose = () => {
    setDraftMessage(null);
    setError(null);
    setCopiedDone(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraftMessage(null);
        setError(null);
        setCopiedDone(false);
        onClose();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const sendReminder = async (channel: "in_app" | "whatsapp" | "copy") => {
    setError(null);
    setSendingChannel(channel);
    try {
      const res = await fetch(`/api/pots/${potSlug}/remind`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          remindAll,
          ...(remindAll ? {} : { contributionId: targets[0]?._id }),
          channel,
          customMessage: message,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not send reminder.");
        return;
      }

      if (channel === "copy") {
        const copied = await copyTextSafely(json.message || message);
        if (copied) {
          setCopiedDone(true);
          onSuccess(
            `Reminder logged and copied for ${json.remindedNames?.join(", ") || "unpaid roommates"}.`,
          );
          setTimeout(() => handleClose(), 700);
        } else {
          onSuccess(
            `Reminder logged for ${json.remindedNames?.join(", ") || "unpaid roommates"}. Select and copy the message text manually.`,
          );
        }
        return;
      }

      if (channel === "whatsapp" && json.whatsappUrl) {
        window.open(json.whatsappUrl, "_blank", "noopener,noreferrer");
        onSuccess(
          `WhatsApp reminder prepared and logged for ${json.remindedNames?.join(", ") || "unpaid roommates"}.`,
        );
        handleClose();
        return;
      }

      onSuccess(
        `In-app reminder sent to ${json.remindedNames?.join(", ") || "unpaid roommates"}.`,
      );
      handleClose();
    } catch {
      setError("Network error while sending reminder.");
    } finally {
      setSendingChannel(null);
    }
  };

  const totalDue = targets.reduce((sum, t) => sum + t.expectedAmount, 0);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Send payment reminder"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sendingChannel) handleClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="w-full max-w-md overflow-hidden rounded-[26px] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF5DF] text-[#9A5B00]">
                  <BellRinging size={19} weight="fill" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-[#191C1F]">
                    {remindAll
                      ? `Remind ${targets.length} unpaid ${targets.length === 1 ? "roommate" : "roommates"}`
                      : `Remind ${targets[0]?.roommateName ?? "roommate"}`}
                  </h2>
                  <p className="truncate text-xs text-[#656B72]">
                    {formatNgn(totalDue)} outstanding · Logged in pot activity
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(sendingChannel)}
                onClick={handleClose}
                aria-label="Close reminder modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] hover:bg-black/10 disabled:opacity-40"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* Targeted Contributors Pills */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {targets.map((t) => (
                <span
                  key={t._id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F6F8] px-3 py-1 text-xs font-medium text-[#191C1F]"
                >
                  <span>{t.roommateName}</span>
                  <span className="font-mono text-[11px] font-semibold text-[#9A5B00]">
                    {formatNgn(t.expectedAmount)}
                  </span>
                </span>
              ))}
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[#B42318]">
                <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-4 space-y-1.5">
              <label
                htmlFor="reminder-message"
                className="block text-xs font-semibold text-[#191C1F]"
              >
                Reminder message
              </label>
              <textarea
                id="reminder-message"
                rows={4}
                value={message}
                onChange={(e) => setDraftMessage(e.target.value)}
                className="rumi-input min-h-[104px] resize-none text-xs leading-relaxed"
              />
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={Boolean(sendingChannel) || !message.trim()}
                onClick={() => void sendReminder("whatsapp")}
                className="rumi-pill-dark w-full px-5 py-3 text-xs"
              >
                <WhatsappLogo size={16} weight="fill" className="text-emerald-400" />
                <span>
                  {sendingChannel === "whatsapp"
                    ? "Opening WhatsApp..."
                    : "Send via WhatsApp & Log"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(sendingChannel) || !message.trim()}
                  onClick={() => void sendReminder("in_app")}
                  className="rumi-pill-outline min-h-[42px] px-3 py-2 text-xs"
                >
                  <PaperPlaneRight size={14} weight="bold" />
                  <span>
                    {sendingChannel === "in_app"
                      ? "Sending..."
                      : "In-App Nudge"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(sendingChannel) || !message.trim()}
                  onClick={() => void sendReminder("copy")}
                  className="rumi-pill-outline min-h-[42px] px-3 py-2 text-xs"
                >
                  {copiedDone ? (
                    <Check size={14} weight="bold" className="text-[#0B7A43]" />
                  ) : (
                    <Copy size={14} weight="bold" />
                  )}
                  <span>{copiedDone ? "Copied" : "Copy Text"}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[#656B72]">
                <CheckCircle size={13} weight="fill" className="shrink-0 text-[#0B7A43]" />
                <span>
                  Signed-in roommates also see this reminder live on their rumi
                  dashboard.
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
