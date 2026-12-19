import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { z } from "zod";
import { ApiError, ConnectionError, request, requestPrivateImage } from "@/api/client";
import { apiOrigin } from "@/api/config";
import { purgeAccount } from "@/database/storage";
import { leaseValid, personSchema, type Person } from "./access";

const sessionKey = "afagh.session.v1";
const storeOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const minimalPerson = personSchema.pick({ id: true, role: true, status: true, instituteId: true });
const storedSchema = z.object({
  token: z.string().min(1),
  origin: z.string(),
  generation: z.uuid(),
  profile: minimalPerson,
  verifiedAt: z.number().finite(),
});
type Stored = z.infer<typeof storedSchema>;
type SessionState = {
  status: "loading" | "guest" | "verified" | "offline" | "needs-online" | "expired" | "blocked";
  user: Person | null;
  scope: string | null;
};

export const useSession = create<SessionState>(() => ({
  status: "loading",
  user: null,
  scope: null,
}));

let current: Stored | null = null;
let actions = Promise.resolve();

function serialized(task: () => Promise<void>): Promise<void> {
  const run = actions.then(task);
  actions = run.then(() => undefined, () => undefined);
  return run;
}

function scopeOf(entry: Stored) {
  return `${entry.profile.id}:${entry.profile.instituteId ?? "-"}:${entry.generation}`;
}

function storageFailure() {
  useSession.setState({ status: "needs-online", user: null, scope: null });
}

export function networkUnavailable() {
  if (!current) return;
  if (current.profile.role === "customer" && current.profile.status === "active" && leaseValid(current.verifiedAt)) {
    useSession.setState({
      status: "offline",
      scope: scopeOf(current),
      user: { ...current.profile, fullName: "", permissions: {} },
    });
  } else {
    storageFailure();
  }
}

async function store(entry: Stored) {
  await SecureStore.setItemAsync(sessionKey, JSON.stringify(entry), storeOptions);
}

async function clear(status: "guest" | "expired" | "blocked") {
  const former = current;
  if (status === "guest") await SecureStore.deleteItemAsync(sessionKey, storeOptions);
  current = null;
  useSession.setState({ status, user: null, scope: null });
  if (status !== "guest") await SecureStore.deleteItemAsync(sessionKey, storeOptions);
  if (former) await purgeAccount(scopeOf(former)).catch(() => undefined);
}

async function setVerified(token: string, user: Person) {
  if (!apiOrigin) throw new Error("نشانی سرور مشخص نشده است.");
  const previous = current;
  const sameScope = previous?.profile.id === user.id && previous.profile.instituteId === user.instituteId
    && previous.profile.role === user.role && previous.profile.status === user.status;
  const entry = {
    token,
    origin: apiOrigin,
    generation: sameScope ? previous.generation : randomUUID(),
    profile: minimalPerson.parse(user),
    verifiedAt: Date.now(),
  };
  await store(entry);
  current = entry;
  useSession.setState({ status: "verified", user, scope: scopeOf(entry) });
  if (previous && !sameScope) await purgeAccount(scopeOf(previous)).catch(() => undefined);
}

export function recheckSession(): Promise<void> {
  return serialized(async () => {
    try {
      if (!current && useSession.getState().status === "loading") {
        const value = await SecureStore.getItemAsync(sessionKey, storeOptions);
        if (value) {
          const restored = storedSchema.safeParse(JSON.parse(value));
          if (restored.success && restored.data.origin === apiOrigin) current = restored.data;
          else await clear("guest");
        }
      }
      if (!current) {
        if (useSession.getState().status === "loading") useSession.setState({ status: "guest" });
        return;
      }

      const { token } = current;
      const user = personSchema.parse(await request("/api/auth/me", { token }));
      await setVerified(token, user);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        await clear(error.status === 401 ? "expired" : "blocked");
        return;
      }
      if (error instanceof ConnectionError && current) {
        networkUnavailable();
        return;
      }
      storageFailure();
    }
  });
}

export function enforceOfflineLease() {
  if (useSession.getState().status === "offline" && (!current || !leaseValid(current.verifiedAt))) storageFailure();
}

export function requestOtp(phone: string) {
  return request<{ resendAfter: number }>("/api/auth/request-otp", { method: "POST", body: { phone } });
}

export function verifyOtp(phone: string, code: string, fullName: string) {
  return serialized(async () => {
    const payload = await request<{ token: string }>("/api/auth/verify-otp", {
      method: "POST",
      body: { phone, code, full_name: fullName.trim() },
    });
    const token = z.string().min(1).parse(payload.token);
    const user = personSchema.parse(await request("/api/auth/me", { token }));
    await setVerified(token, user);
  });
}

export function signOut() {
  return serialized(() => clear("guest"));
}

async function withAccount<T>(scope: string, load: (token: string) => Promise<T>): Promise<T> {
  const entry = current;
  if (!entry || scopeOf(entry) !== scope || useSession.getState().scope !== scope) {
    throw new ApiError(401, "ابتدا وارد حساب شوید.");
  }
  try {
    const data = await load(entry.token);
    if (current?.generation !== entry.generation || useSession.getState().scope !== scope) {
      throw new ApiError(401, "حساب کاربری تغییر کرده است.");
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && current?.generation === entry.generation) {
      await serialized(async () => {
        if (current?.generation === entry.generation) await clear("expired");
      });
    }
    if (error instanceof ApiError && error.status === 403 && current?.generation === entry.generation) {
      void recheckSession().catch(() => undefined);
    }
    throw error;
  }
}

export function authenticatedRequest<T>(scope: string, path: string, options?: Parameters<typeof request>[1]): Promise<T> {
  return withAccount(scope, (token) => request<T>(path, { ...options, token }));
}

export function authenticatedImage(scope: string, path: string, signal?: AbortSignal) {
  return withAccount(scope, (token) => requestPrivateImage(path, token, signal));
}

export function realtimeToken(scope: string) {
  return current && scopeOf(current) === scope && useSession.getState().status === "verified" ? current.token : null;
}
