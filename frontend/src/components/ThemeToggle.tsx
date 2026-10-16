"use client";

import { useEffect } from "react";
import Icon from "@/components/Icon";
import { useTheme, initTheme, type ThemeMode } from "@/lib/theme";

const THEME_LABELS: Record<ThemeMode, string> = {
  system: "سیستم",
  light: "روز",
  dark: "شب",
};

/** انتخاب حالت روز، شب یا هماهنگی خودکار با تنظیم دستگاه */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const mode = useTheme((state) => state.mode);
  const setMode = useTheme((state) => state.set);
  const cycleMode = useTheme((state) => state.toggle);

  useEffect(() => {
    initTheme();
  }, []);

  if (compact) {
    const icon = mode === "system" ? "monitor" : mode === "dark" ? "moon" : "sun";
    return (
      <button
        type="button"
        onClick={cycleMode}
        title={`حالت نمایش: ${THEME_LABELS[mode]}؛ برای تغییر کلیک کنید`}
        aria-label={`حالت نمایش: ${THEME_LABELS[mode]}؛ برای تغییر کلیک کنید`}
        className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/10 hover:text-accent"
      >
        <Icon name={icon} size={19} />
      </button>
    );
  }

  return (
    <label className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm font-medium">حالت نمایش</span>
      <select
        aria-label="حالت نمایش"
        value={mode}
        onChange={(event) => setMode(event.target.value as ThemeMode)}
        className="input min-w-[140px] max-w-full"
      >
        <option value="system">سیستم دستگاه</option>
        <option value="light">روز روشن</option>
        <option value="dark">شب تاریک</option>
      </select>
    </label>
  );
}
