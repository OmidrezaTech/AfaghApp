"use client";

import { useCallback, useEffect, useState } from "react";

const COOLDOWN_SECONDS = 180;
const STORAGE_PREFIX = "afagh_otp_resend_until:";

export function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function normalizePhone(phone: string) {
  let normalized = normalizeDigits(phone).trim().replace(/[\s-]/g, "");
  if (normalized.startsWith("+98")) normalized = `0${normalized.slice(3)}`;
  if (normalized.startsWith("98") && normalized.length === 12)
    normalized = `0${normalized.slice(2)}`;
  return normalized;
}

function readRemaining(key: string) {
  const deadline = Number(window.localStorage.getItem(key) ?? 0);
  if (!Number.isFinite(deadline) || deadline <= Date.now()) {
    window.localStorage.removeItem(key);
    return 0;
  }
  return Math.ceil((deadline - Date.now()) / 1000);
}

export function useOtpResendCooldown(phone: string) {
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const normalizedPhone = normalizePhone(phone);
  const storageKey = normalizedPhone
    ? `${STORAGE_PREFIX}${normalizedPhone}`
    : "";

  useEffect(() => {
    if (!storageKey) {
      setRemainingSeconds(0);
      return;
    }

    const sync = () => setRemainingSeconds(readRemaining(storageKey));
    sync();
    const interval = window.setInterval(sync, 1000);
    return () => window.clearInterval(interval);
  }, [storageKey]);

  const startCooldown = useCallback(
    (seconds = COOLDOWN_SECONDS) => {
      if (!storageKey) return;
      const boundedSeconds = Math.max(1, Math.ceil(seconds));
      window.localStorage.setItem(
        storageKey,
        String(Date.now() + boundedSeconds * 1000),
      );
      setRemainingSeconds(boundedSeconds);
    },
    [storageKey],
  );

  return { remainingSeconds, startCooldown };
}

export function formatOtpCountdown(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`.replace(/[0-9]/g, (digit) =>
    String.fromCharCode(digit.charCodeAt(0) + 1728),
  );
}
