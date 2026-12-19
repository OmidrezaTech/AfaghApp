import { router, Slot } from "expo-router";
import { act, renderRouter, testRouter, waitFor } from "expo-router/testing-library";
import { Text } from "react-native";
import AppLayout from "@/app/_layout";
import Index from "@/app/index";
import NotFound from "@/app/+not-found";
import { useSession } from "@/auth/session";

jest.mock("@/auth/session", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  const initial: ReturnType<typeof useSession.getState> = { status: "guest", user: null, scope: null };
  return { useSession: create(() => initial) };
});
jest.mock("@/sync/runtime", () => ({ beginLifecycle: () => () => undefined, connectRealtime: () => () => undefined }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: async () => true, hideAsync: async () => undefined }));

const guest = { status: "guest", user: null, scope: null } as const;
const active = {
  status: "verified", scope: "8:-:test", user: {
    id: 8, role: "customer", status: "active", fullName: "مشتری آزمون", instituteId: null, permissions: {},
  },
} as const;

const routes = {
  _layout: AppLayout,
  index: Index,
  "+not-found": NotFound,
  "(auth)/_layout": Slot,
  "(auth)/login": () => <Text>ورود</Text>,
  "(workspace)/_layout": Slot,
  "(workspace)/customer/index": () => <Text>پیشخوان</Text>,
  "(workspace)/customer/orders/[id]": () => <Text>سفارش</Text>,
};

beforeEach(() => useSession.setState(guest));

test("an obsolete public URL opens login for a guest", async () => {
  const navigation = renderRouter(routes, { initialUrl: "/services" });
  await waitFor(() => expect(navigation.getPathname()).toBe("/login"));
});

test("a restored active session opens the workspace, and sign-out removes protected navigation history", async () => {
  useSession.setState(active);
  const navigation = renderRouter(routes);
  await waitFor(() => expect(navigation.getPathname()).toBe("/customer"));
  testRouter.push("/customer/orders/41");

  act(() => {
    useSession.setState(guest);
    router.replace("/login");
  });

  await waitFor(() => expect(navigation.getPathname()).toBe("/login"));
  expect(navigation.getRouterState()?.routes.some((route) => route.name === "(workspace)")).toBe(false);
});
