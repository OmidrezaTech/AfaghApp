"use client";

import { useEffect } from "react";
import Icon from "@/components/Icon";
import { useTheme, initTheme } from "@/lib/theme";

/** دکمه تغییر دارک/لایت — خورشید در دارک، ماه در لایت */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const mode = useTheme((s) => s.mode);
  const toggle = useTheme((s) => s.toggle);

  // هماهنگ‌سازی store با کلاس اولیه <html> (که ThemeScript ست کرده)
  useEffect(() => {
    initTheme();
  }, []);

  const dark = mode === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? "حالت روشن" : "حالت تاریک"}
      aria-label={dark ? "حالت روشن" : "حالت تاریک"}
      className={
        compact
          ? "flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/10 hover:text-accent"
          : "btn-ghost w-full"
      }
    >
      <Icon name={dark ? "sun" : "moon"} size={compact ? 20 : 16} />
      {!compact && <span>{dark ? "حالت روشن" : "حالت تاریک"}</span>}
    </button>
  );
}
