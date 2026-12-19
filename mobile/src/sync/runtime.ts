import NetInfo from "@react-native-community/netinfo";
import { focusManager, onlineManager, type QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";
import { io } from "socket.io-client";
import { apiOrigin } from "@/api/config";
import { enforceOfflineLease, networkUnavailable, realtimeToken, recheckSession, useSession } from "@/auth/session";
import { updateConnectivity, useConnectivity } from "@/core/network";
import { beginOutbox } from "@/offline/outbox-runtime";

export function beginLifecycle(client: QueryClient) {
  const stopOutbox = beginOutbox(client);
  void recheckSession();
  const unsubscribe = NetInfo.addEventListener((state) => {
    const available = state.isConnected === false || state.isInternetReachable === false ? false : state.isConnected;
    const previous = useConnectivity.getState().available;
    updateConnectivity(available);
    onlineManager.setOnline(available !== false);
    if (available === false) networkUnavailable();
    if (available === true && previous !== true && useSession.getState().status !== "loading") {
      void recheckSession().then(() => client.invalidateQueries());
    }
  });
  const app = AppState.addEventListener("change", (status) => {
    focusManager.setFocused(status === "active");
    if (status === "active") {
      enforceOfflineLease();
      void recheckSession().then(() => client.invalidateQueries());
    }
  });
  const lease = setInterval(enforceOfflineLease, 30_000);
  const removeSessionListener = useSession.subscribe((next, old) => {
    if (old.scope && next.scope !== old.scope) {
      void client.cancelQueries({ queryKey: ["account", old.scope] });
      client.removeQueries({ queryKey: ["account", old.scope] });
    }
  });
  return () => {
    clearInterval(lease);
    removeSessionListener();
    unsubscribe();
    app.remove();
    stopOutbox();
  };
}

export function connectRealtime(client: QueryClient, scope: string) {
  const role = useSession.getState().user?.role;
  if (role === "admin" || role === "support") return;
  const token = realtimeToken(scope);
  if (!apiOrigin || !token) return;
  const socket = io(apiOrigin, {
    path: "/socket.io",
    addTrailingSlash: false,
    auth: { token },
    transports: ["websocket", "polling"],
    tryAllTransports: true,
    reconnection: true,
    timeout: 12_000,
  });
  let batch: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    if (batch) return;
    batch = setTimeout(() => {
      batch = undefined;
      if (useSession.getState().scope === scope) void client.invalidateQueries({ queryKey: ["account", scope] });
    }, 350);
  };
  for (const event of ["connect", "order:new", "order:status", "message:new", "message:review", "support:new-message"]) {
    socket.on(event, refresh);
  }
  return () => {
    if (batch) clearTimeout(batch);
    socket.removeAllListeners();
    socket.disconnect();
  };
}
