"use client";

import { useCallback } from "react";
import { useWebHaptics } from "web-haptics/react";

/**
 * Triggers native haptic vibration feedback on supported devices (Android Web
 * Vibration API and iOS Safari haptics via web-haptics) and safely no-ops on
 * unsupported browsers or desktop devices.
 */
export function useTransactionHaptics() {
  const { trigger, isSupported } = useWebHaptics();

  const vibrateSuccess = useCallback(() => {
    try {
      const maybePromise = trigger("success");
      if (maybePromise && typeof maybePromise.catch === "function") {
        maybePromise.catch(() => {});
      }
    } catch {
      // Gracefully ignore when device/browser blocks vibration
    }
  }, [trigger]);

  const vibrateError = useCallback(() => {
    try {
      const maybePromise = trigger("error");
      if (maybePromise && typeof maybePromise.catch === "function") {
        maybePromise.catch(() => {});
      }
    } catch {
      // Gracefully ignore when device/browser blocks vibration
    }
  }, [trigger]);

  return {
    vibrateSuccess,
    vibrateError,
    isSupported,
  };
}
