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

  const options: { mode: ThemeMode; label: string; icon: string }[] = [
    { mode: "dark", label: "شب", icon: "moon" },
    { mode: "light", label: "روز", icon: "sun" },
    { mode: "system", label: "سیستم", icon: "monitor" },
  ];

  return (
    <div className="theme-mode-picker">
      <span className="text-sm font-medium">حالت نمایش</span>
      <div className="theme-mode-options" role="group" aria-label="حالت نمایش">
        {options.map((option) => (
          <button
            key={option.mode}
            type="button"
            aria-pressed={mode === option.mode}
            onClick={() => setMode(option.mode)}
            className={"theme-mode-option " + (mode === option.mode ? "is-active" : "")}
          >
            <Icon name={option.icon} size={17} />
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
