"use client";

import { io } from "socket.io-client";
import { SOCKET_URL } from "./types";
import { getToken } from "./api";

let socket: ReturnType<typeof io> | null = null;

export function getSocket() {
  if (typeof window === "undefined") return null;
  if (!socket) {
    socket = io(SOCKET_URL, {
      auth: { token: getToken() },
      autoConnect: true,
      transports: ["websocket", "polling"],
    });
  }
  return socket;
}

export function reconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  return getSocket();
}
