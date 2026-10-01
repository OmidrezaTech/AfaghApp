"use client";

import { create } from "zustand";

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: "info" | "success" | "warn" | "danger";
  href?: string; // اگر باشد، کلیک روی توست به این مسیر می‌رود
}

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...t, id }] }));
    // حذف خودکار بعد از ۶ ثانیه
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 6000);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** میانبر برای فراخوانی از هرجای کلاینت */
export function notify(title: string, body?: string, tone: Toast["tone"] = "info", href?: string) {
  useToasts.getState().push({ title, body, tone, href });
}
