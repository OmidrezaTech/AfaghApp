"use client";

import { create } from "zustand";

type Mode = "dark" | "light";

interface ThemeState {
  mode: Mode;
  set: (m: Mode) => void;
  toggle: () => void;
}

function apply(m: Mode) {
  const root = document.documentElement;
  root.classList.toggle("dark", m === "dark");
  root.style.colorScheme = m;
}

export const useTheme = create<ThemeState>((set, get) => ({
  mode: "light",
  set: (m) => {
    apply(m);
    try {
      localStorage.setItem("afagh-theme", m);
    } catch {}
    set({ mode: m });
  },
  toggle: () => get().set(get().mode === "dark" ? "light" : "dark"),
}));

/** بعد از mount صدا زده می‌شود تا store با کلاس <html> هماهنگ شود */
export function initTheme() {
  const root = document.documentElement;
  const isDark = root.classList.contains("dark");
  useTheme.setState({ mode: isDark ? "dark" : "light" });
}
