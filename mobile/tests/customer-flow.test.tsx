import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { LoginScreen } from "@/features/auth/screens";
import { NewOrderScreen, OrderDetailsScreen } from "@/features/orders/screens";
import OutboxScreen from "@/features/workspace/outbox";
import { requestOtp, useSession, verifyOtp } from "@/auth/session";
import { queueOperation } from "@/offline/outbox-runtime";

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
const mockRefetch = jest.fn();
const mockItem = { id: 53, name: "پیگیری کارت ملی", slug: "card", description: "پیگیری وضعیت کارت", price: 0 };
const mockCategory = { id: 21, slug: "identity", name: "استعلام و هویت", items: [mockItem] };
const mockOrder = { id: 41, customerId: 8, operatorId: 12, status: "invoiced", title: "استعلام و هویت", createdAt: null };
const mockOperation = "4caa465e-c2ec-4c64-94da-b9ac0eb9033a";

function mockResource<T>(value: T) {
  return { data: { value, cached: false }, refetch: mockRefetch, error: null };
}

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));
jest.mock("@shopify/flash-list", () => ({
  FlashList: ({ data, renderItem, ListHeaderComponent, ListEmptyComponent }: {
    data: unknown[]; renderItem: (cell: { item: unknown }) => ReactElement;
    ListHeaderComponent: ReactElement; ListEmptyComponent: ReactElement;
  }) => {
    const React = jest.requireActual<typeof import("react")>("react");
    const { View } = jest.requireActual<typeof import("react-native")>("react-native");
    return <View>{ListHeaderComponent}{data.length ? data.map((item, index) => <React.Fragment key={index}>
      {renderItem({ item })}
    </React.Fragment>) : ListEmptyComponent}</View>;
  },
}));
jest.mock("@/auth/session", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  const initial: ReturnType<typeof useSession.getState> = { status: "guest", user: null, scope: null };
  const store = create(() => initial);
  return {
    useSession: store,
    requestOtp: jest.fn().mockResolvedValue({ resendAfter: 60 }),
    verifyOtp: jest.fn(async () => store.setState({ status: "verified", scope: "8:-:test", user: {
      id: 8, role: "customer", status: "active", fullName: "مشتری آزمون", instituteId: null, permissions: {},
    } })),
  };
});
jest.mock("@/features/orders/repository", () => ({
  useOrderCatalog: () => mockResource([{ ...mockCategory, items: [{ ...mockItem, basePrice: 0 }] }]),
  useOrder: () => mockResource(mockOrder),
  useOrderChat: () => mockResource([{ id: 9, senderId: 12, body: "پیام اپراتور", kind: "text", createdAt: null }]),
  useInvoice: () => mockResource({ id: 5, amount: 12500, items: [{ id: 1, title: "تعرفه ثبت‌شده", quantity: 1, unitPrice: 12500 }] }),
}));
jest.mock("@/features/workspace/repository", () => ({
  readMyDraft: jest.fn().mockResolvedValue(null),
  writeMyDraft: jest.fn().mockResolvedValue(undefined),
  useOnlineAction: () => ({}),
  useAccountResource: () => mockResource({ profileComplete: true, fullName: "مشتری آزمون" }),
}));
jest.mock("@/features/workspace/protected-image", () => ({ PrivatePreview: () => null }));
jest.mock("@/offline/outbox-runtime", () => ({ queueOperation: jest.fn(), wakeOutbox: jest.fn() }));
jest.mock("@/offline/outbox-store", () => ({
  listOutbox: async () => [{ operation_id: mockOperation, kind: "order", status: "applied", entity_id: 41, created_at: 1 }],
}));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

test("customer signs in to the panel, chooses a service and reads the confirmed order and invoice", async () => {
  const press = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = render(<QueryClientProvider client={client}><LoginScreen /></QueryClientProvider>);
  const open = (params: Record<string, string>, component: ReactElement) => {
    mockParams = params;
    page.rerender(<QueryClientProvider client={client}>{component}</QueryClientProvider>);
  };

  expect(screen.queryByText("بازگشت به خدمات")).toBeNull();
  fireEvent.changeText(screen.getByLabelText("شماره همراه"), "+۹۸۹۱۰۰۰۰۴۰۰۱");
  press("دریافت کد تأیید");
  const code = await screen.findByLabelText("کد تأیید");
  expect(requestOtp).toHaveBeenCalledWith("09100004001");
  fireEvent.changeText(code, "۱۲۳۴۵");
  press("تأیید و ادامه");
  await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith("/customer"));
  expect(verifyOtp).toHaveBeenCalledWith("09100004001", "12345", "");
  expect(useSession.getState().status).toBe("verified");

  jest.mocked(queueOperation).mockResolvedValue(mockOperation);
  open({}, <NewOrderScreen />);
  const category = await screen.findByRole("radio", { name: /استعلام و هویت/, disabled: false });
  fireEvent.press(category);
  press(/پیگیری کارت ملی.*پس از بررسی/);
  const submit = await screen.findByRole("button", { name: "ثبت درخواست", disabled: false });
  act(() => { fireEvent.press(submit); fireEvent.press(submit); });
  expect(queueOperation).toHaveBeenCalledTimes(1);
  expect(queueOperation).toHaveBeenCalledWith("8:-:test", { kind: "order", serviceTypeId: 21, description: "خدمت انتخابی: پیگیری کارت ملی" });
  await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith({ pathname: "/outbox", params: { orderOperation: mockOperation } }));

  open({ orderOperation: mockOperation }, <OutboxScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith({ pathname: "/customer/orders/[id]", params: { id: "41" } }));
  open({ id: "41" }, <OrderDetailsScreen />);
  await screen.findByLabelText("پیام");
  expect(screen.getByText("دارای فاکتور", { exact: false })).toBeTruthy();
  expect(screen.getByText("پیام اپراتور")).toBeTruthy();
  expect(screen.getAllByText("۱۲٬۵۰۰ تومان")).toHaveLength(3);
  page.unmount();
  client.clear();
}, 35_000);
