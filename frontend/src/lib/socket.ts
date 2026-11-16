"use client";

import { io, type Socket } from "socket.io-client";
import { SOCKET_URL } from "./types";
import { getToken } from "./api";

let socket: Socket | null = null;
let manualClose = false;

/**
 * اتصال Socket.IO سراسری.
 *
 * تنظیمات مهم برای اینکه realtime روی سرور واقعی هم کار کند:
 *  - `path` صریح: همان مسیری که بک‌اند mount کرده است
 *  - `transports`: اول polling (سازگار با پروکسی/NGINX و TLS) و اگر نشد websocket
 *  - retry پیش‌فرض با تأخیر کم تا قطعی‌های کوتاه سریع جبران شوند
 *  - روی قطع، اتصال‌های بعدی دوباره برقرار می‌شوند (پایداری بلندمدت)
 */
export function getSocket(): Socket | null {
  if (typeof window === "undefined") return null;

  if (!socket) {
    manualClose = false;
    socket = io(SOCKET_URL, {
      auth: { token: getToken() },
      path: "/socket.io",
      // Next redirects a trailing slash before proxying; avoid that round trip
      // so WebSocket upgrades can use the same origin directly.
      addTrailingSlash: false,
      autoConnect: true,
      // polling اول → اگر مسدود شود خودکار به websocket سوییچ می‌کند
      transports: ["polling", "websocket"],
      upgrade: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      timeout: 12000,
      withCredentials: true,
    });
  }
  return socket;
}

/** بستن کامل اتصال (برای خروج از حساب) */
export function disconnectSocket() {
  manualClose = true;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

/**
 * اتصال دوباره با توکن جدید — بعد از ورود مجدد لازم است چون توکن عوض می‌شود
 * و اتصال قبلی با توکن کهنه رد می‌شود.
 */
export function reconnectSocket() {
  disconnectSocket();
  manualClose = false;
  return getSocket();
}

/** وضعیت اتصال فعلی */
export function socketConnected(): boolean {
  return !!socket?.connected;
}
