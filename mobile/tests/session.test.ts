import * as SecureStore from "expo-secure-store";
import { ApiError, request } from "@/api/client";
import { authenticatedRequest, signOut, useSession, verifyOtp } from "@/auth/session";

jest.mock("@/api/config", () => ({ apiOrigin: "https://afaghapp.ir" }));
jest.mock("@/api/client", () => ({ ...jest.requireActual("@/api/client"), request: jest.fn() }));
jest.mock("@/database/storage", () => ({ purgeAccount: jest.fn().mockResolvedValue(undefined) }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "4caa465e-c2ec-4c64-94da-b9ac0eb9033a" }));
jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "device",
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

const profile = { id: 8, role: "customer", status: "active", fullName: "مشتری آزمون", instituteId: null };
const mockedRequest = jest.mocked(request);

async function login() {
  mockedRequest.mockResolvedValueOnce({ token: "test-token" }).mockResolvedValueOnce(profile);
  await verifyOtp("09100004001", "12345", "");
  const { scope } = useSession.getState();
  if (!scope) throw new Error("Test session was not established");
  return scope;
}

beforeEach(async () => {
  await signOut();
  mockedRequest.mockReset();
  jest.mocked(SecureStore.deleteItemAsync).mockClear();
});

test("an expired server session removes the SecureStore token and closes the account", async () => {
  const scope = await login();
  mockedRequest.mockRejectedValueOnce(new ApiError(401, "نشست تمام شده است"));
  await expect(authenticatedRequest(scope, "/api/orders/mine")).rejects.toMatchObject({ status: 401 });
  expect(SecureStore.setItemAsync).toHaveBeenCalled();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  expect(useSession.getState()).toEqual({ scope: null, status: "expired", user: null });
  await expect(authenticatedRequest(scope, "/api/orders/mine")).rejects.toMatchObject({ status: 401 });
  expect(mockedRequest).toHaveBeenCalledTimes(3);
});

test("a forbidden order responds with 403 and retains the verified identity", async () => {
  const scope = await login();
  mockedRequest.mockRejectedValueOnce(new ApiError(403, "دسترسی ندارید")).mockResolvedValueOnce(profile);
  await expect(authenticatedRequest(scope, "/api/orders/7")).rejects.toMatchObject({ status: 403 });
  expect(mockedRequest).toHaveBeenLastCalledWith("/api/auth/me", { token: "test-token" });
  expect(useSession.getState()).toMatchObject({ scope, status: "verified" });
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});

test("signing out clears stored credentials and cannot reuse the previous account scope", async () => {
  const scope = await login();
  await signOut();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  expect(useSession.getState()).toEqual({ scope: null, status: "guest", user: null });
  await expect(authenticatedRequest(scope, "/api/orders/mine")).rejects.toMatchObject({ status: 401 });
  expect(mockedRequest).toHaveBeenCalledTimes(2);
});

test("a failed SecureStore cleanup leaves the account signed in for an explicit retry", async () => {
  const scope = await login();
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error("SecureStore unavailable"));
  await expect(signOut()).rejects.toThrow("SecureStore unavailable");
  expect(useSession.getState()).toMatchObject({ scope, status: "verified" });
  await signOut();
  expect(useSession.getState().status).toBe("guest");
});
