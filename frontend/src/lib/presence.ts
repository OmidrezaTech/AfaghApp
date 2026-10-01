"use client";

import { create } from "zustand";

/** وضعیت آنلاین زنده کاربران (از سوکت) */
interface PresenceState {
  online: Record<number, boolean>;
  setPresence: (userId: number, isOnline: boolean) => void;
}

export const usePresence = create<PresenceState>((set) => ({
  online: {},
  setPresence: (userId, isOnline) =>
    set((s) => ({ online: { ...s.online, [userId]: isOnline } })),
}));

export function isOnline(online: Record<number, boolean>, userId?: number | null): boolean {
  if (!userId) return false;
  return !!online[userId];
}
