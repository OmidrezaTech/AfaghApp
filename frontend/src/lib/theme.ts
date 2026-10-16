"use client";

import { create } from "zustand";

export type ThemeMode = "system" | "dark" | "light";

interface ThemeState {
  mode: ThemeMode;
  set: (m: ThemeMode) => void;
  toggle: () => void;
}

function resolvedMode(mode: ThemeMode): "dark" | "light" {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function apply(mode: ThemeMode) {
  const root = document.documentElement;
  const resolved = resolvedMode(mode);
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  root.dataset.theme = mode;
}

function storedMode(): ThemeMode {
  try {
    const value = localStorage.getItem("afagh-theme");
    if (value === "dark" || value === "light" || value === "system")
      return value;
  } catch {}
  return "system";
}

export const useTheme = create<ThemeState>((set, get) => ({
  mode: "system",
  set: (m) => {
    apply(m);
    try {
      localStorage.setItem("afagh-theme", m);
    } catch {}
    set({ mode: m });
  },
  toggle: () => {
    const modes: ThemeMode[] = ["system", "light", "dark"];
    const current = get().mode;
    get().set(modes[(modes.indexOf(current) + 1) % modes.length]);
  },
}));

let mediaQuery: MediaQueryList | null = null;
let mediaChangeHandler: (() => void) | null = null;

/** بعد از mount صدا زده می‌شود تا انتخاب کاربر و حالت سیستم همگام بمانند. */
export function initTheme() {
  const mode = storedMode();
  apply(mode);
  useTheme.setState({ mode });

  if (mediaQuery && mediaChangeHandler) {
    mediaQuery.removeEventListener("change", mediaChangeHandler);
  }
  mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaChangeHandler = () => {
    if (useTheme.getState().mode === "system") apply("system");
  };
  mediaQuery.addEventListener("change", mediaChangeHandler);
}
