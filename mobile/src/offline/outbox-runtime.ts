import { AppState } from "react-native";
import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { authenticatedRequest, useSession } from "@/auth/session";
import { useConnectivity } from "@/core/network";
import { acknowledgment, classifyOutboxError, operation, retryDelay, type Operation } from "./outbox-rules";
import { enqueue, finishOutbox, nextOutbox, type OutboxRow } from "./outbox-store";

const endpoint = "/api/mobile/outbox";
const pulse = create<{ wake: number }>(() => ({ wake: 0 }));
export function wakeOutbox() {
  pulse.setState((state) => ({ wake: state.wake + 1 }));
}

export async function queueOperation(scope: string, value: Operation) {
  const id = await enqueue(scope, value);
  wakeOutbox();
  return id;
}

async function sendOperation(scope: string, row: OutboxRow) {
  const payload = operation.parse(JSON.parse(row.payload));
  const options = { method: "POST" as const, operationId: row.operation_id };
  const response = payload.kind === "order"
    ? await authenticatedRequest<unknown>(scope, endpoint + "/orders", {
      ...options, body: { serviceTypeId: payload.serviceTypeId, description: payload.description },
    })
    : await authenticatedRequest<unknown>(scope, endpoint + "/orders/" + payload.orderId + "/messages", {
      ...options, body: { body: payload.body },
    });
  const receipt = acknowledgment.parse(response);
  if (receipt.operationId !== row.operation_id) throw new Error("Mismatched acknowledgment");
  return receipt.entityId;
}

export function beginOutbox(client: QueryClient) {
  let running = false;
  let requestWhileRunning = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function activeScope() {
    const session = useSession.getState();
    return !stopped && AppState.currentState !== "background" && AppState.currentState !== "inactive"
      && useConnectivity.getState().available !== false && session.status === "verified" ? session.scope : null;
  }

  function schedule(milliseconds: number) {
    if (timer) clearTimeout(timer);
    if (!stopped) timer = setTimeout(kick, Math.max(milliseconds, 100));
  }

  async function drain(scope: string) {
    let enabled = false;
    for (let count = 0; count < 10 && activeScope() === scope; count += 1) {
      const row = await nextOutbox(scope);
      if (!row) return;
      if (row.available_at > Date.now()) {
        schedule(row.available_at - Date.now());
        return;
      }
      if (!enabled) {
        const remote = await authenticatedRequest<{ version: number }>(scope, endpoint);
        if (remote.version !== 1) throw new Error("Unsupported server outbox");
        enabled = true;
      }
      let id: number | undefined;
      try {
        id = await sendOperation(scope, row);
      } catch (error) {
        if (useSession.getState().scope !== scope) return;
        const outcome = classifyOutboxError(error);
        const delay = Math.max(outcome.retryAfter ? outcome.retryAfter * 1000 : 0, retryDelay(row.attempts + 1));
        await finishOutbox(scope, row, outcome.status, Date.now() + delay, outcome.message, null);
      }
      if (id !== undefined) await finishOutbox(scope, row, "applied", Date.now(), null, id);
      void client.invalidateQueries({ queryKey: ["account", scope] });
    }
    if (activeScope() === scope) schedule(100);
  }

  function kick() {
    if (running) {
      requestWhileRunning = true;
      return;
    }
    const scope = activeScope();
    if (!scope) return;
    if (timer) clearTimeout(timer);
    running = true;
    void drain(scope).catch(() => schedule(30_000)).finally(() => {
      running = false;
      if (requestWhileRunning) {
        requestWhileRunning = false;
        kick();
      }
    });
  }

  const unregisterPulse = pulse.subscribe(kick);
  const unregisterNetwork = useConnectivity.subscribe((next, old) => {
    if (next.available !== old.available) kick();
  });
  const unregisterSession = useSession.subscribe((next, old) => {
    if (next.scope !== old.scope || next.status !== old.status) kick();
  });
  const app = AppState.addEventListener("change", (status) => { if (status === "active") kick(); });
  kick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    unregisterPulse();
    unregisterNetwork();
    unregisterSession();
    app.remove();
  };
}
