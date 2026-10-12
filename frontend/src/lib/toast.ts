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
  clear: () => void;
}

let nextId = 1;

/** نمایش توست بعد از چند ثانیه خودش محو می‌شود (آزاردهنده نباشد) */
const AUTO_DISMISS_MS = 5000;
const MAX_VISIBLE = 3;

/** کلید یکتای توست تا پیام تکراری دوباره بالا نیاید */
const dedupeKey = (t: Omit<Toast, "id">) =>
  `${t.title}|${t.body ?? ""}|${t.tone}`;

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const key = dedupeKey(t);

    // اگر همین پیام همین حالا روی صفحه است، دوباره اضافه نمی‌شود
    const existing = get().toasts.find((x) => dedupeKey(x) === key);
    if (existing) return;

    const id = nextId++;
    // فقط چند توست همزمان دیده شود تا صفحه شلوغ نشود
    set((s) => ({ toasts: [...s.toasts.slice(-(MAX_VISIBLE - 1)), { ...t, id }] }));

    setTimeout(
      () => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
      AUTO_DISMISS_MS,
    );
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  clear: () => set({ toasts: [] }),
}));

/** میانبر برای فراخوانی از هرجای کلاینت */
export function notify(
  title: string,
  body?: string,
  tone: Toast["tone"] = "info",
  href?: string,
) {
  useToasts.getState().push({ title, body, tone, href });
}