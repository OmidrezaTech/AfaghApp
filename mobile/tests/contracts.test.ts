import { resolveApiOrigin } from "../src/api/config";
import { afterLogin, newOrderLogin, workspaceLogin } from "../src/auth/continuation";
import type { Person } from "../src/auth/access";
import { asciiDigits, date, iranianPhone, money, positiveId, searchText, servicePrice } from "../src/core/format";
import { messageHistory, orderSummary } from "../src/features/orders/contracts";
import { dockSelection, workspaceDock, workspaceMenu } from "../src/features/workspace/navigation";

test("API origin only permits production HTTPS and local development cleartext", () => {
  expect(resolveApiOrigin("http://10.0.2.2:8000", "production")).toBeNull();
  expect(resolveApiOrigin("http://10.0.2.2:8000/api/", "test")).toBe("http://10.0.2.2:8000");
  expect(resolveApiOrigin("http://outside.example", "development")).toBeNull();
  expect(resolveApiOrigin("https://staff@outside.example", "production")).toBeNull();
  expect(resolveApiOrigin("https://outside.example/misc", "production")).toBeNull();
  expect(resolveApiOrigin("https://outside.example/", "production")).toBe("https://outside.example");
  expect(resolveApiOrigin("javascript:alert(1)", "production")).toBeNull();
  expect(resolveApiOrigin("file:///data/local", "test")).toBeNull();
});

test("formats Iranian phone, money, and search input", () => {
  expect(iranianPhone("+۹۸-۹۱۲ ۳۴۵ ۶۷۸۹")).toBe("09123456789");
  expect(asciiDigits("۰١۲٣")).toBe("0123");
  expect(money(2500)).toBe("۲٬۵۰۰ تومان");
  expect(date("2026-03-21T08:30:00Z")).toContain("۱۴۰۵");
  expect(searchText("كارت‌هاي ملّي")).toBe("کارت های ملی");
  expect(positiveId("12")).toBe(12);
  expect(positiveId("12e1")).toBe(0);
  expect(positiveId("9007199254740992")).toBe(0);
});

test("zero and absent tariffs are shown as subject to review", () => {
  expect(servicePrice(0)).toBe("پس از بررسی");
  expect(servicePrice(null)).toBe("پس از بررسی");
  expect(servicePrice(2500)).toBe("۲٬۵۰۰ تومان");
});

test("OTP continuation accepts only validated customer routes and identifiers", () => {
  const customer: Person = { id: 8, role: "customer", status: "active", fullName: "مشتری", instituteId: null, permissions: {} };
  const selection = { service: "21", item: "53" };
  expect(newOrderLogin("21", "53")).toEqual({ pathname: "/login", params: selection });
  expect(workspaceLogin("/customer/new", selection)).toEqual({ pathname: "/login", params: selection });
  expect(afterLogin(customer, selection)).toEqual({ pathname: "/customer/new", params: selection });
  expect(afterLogin(customer, { ...selection, item: ["1", "2"] })).toEqual({ pathname: "/customer/new", params: { service: "21" } });
  expect(afterLogin(customer, { service: "//external.example" })).toBe("/customer");
  expect(workspaceLogin("/customer/orders/22", {})).toEqual({ pathname: "/login", params: { order: "22" } });
  expect(afterLogin(customer, { order: "22" })).toEqual({ pathname: "/customer/orders/[id]", params: { id: "22" } });
  expect(afterLogin({ ...customer, role: "operator" }, selection)).toBe("/operator");
  expect(afterLogin({ ...customer, role: "institute_manager" }, {})).toBe("/institute");
  expect(afterLogin({ ...customer, role: "admin" }, {})).toBe("/office/admin");
  expect(afterLogin({ ...customer, role: "support", permissions: { chats: true } }, {})).toBe("/office/support");
  expect(afterLogin({ ...customer, status: "pending" }, selection)).toBe("/pending");
});

test("offline order and history projections omit attachment payloads", () => {
  expect(orderSummary({
    id: 3, customerId: 5, operatorId: null, status: "created", title: "خدمت",
    description: "private memo", amount: 12, createdAt: null,
  })).toEqual({ id: 3, customerId: 5, operatorId: null, status: "created", title: "خدمت", createdAt: null });
  const first = { id: 1, senderId: 5, kind: "file", body: "private attachment", createdAt: null };
  const second = { id: 2, senderId: 3, kind: "text", body: "message", createdAt: null };
  expect(messageHistory([second, first, second])).toEqual([{ ...first, body: "" }, second]);
});

test("the workspace dock matches the role and the office drawer only lists permitted screens", () => {
  const support: Person = { id: 8, role: "support", status: "active", fullName: "همکار", instituteId: null, permissions: { chats: true, finance: true } };
  const destinations = workspaceMenu(support, true).flatMap((entry) => "links" in entry ? entry.links.map((link) => link.href) : [entry.href]);
  expect(destinations).toEqual(["/office/admin/payments", "/office/admin/chats", "/office/support"]);
  expect(workspaceMenu(support, false)).toEqual([]);
  expect(workspaceDock("customer").map(({ href }) => href)).toEqual(["/customer", "/customer/vault", "/customer/new", "/customer/wallet", "/profile"]);
  expect(dockSelection("/customer/orders/22", { ...support, role: "customer" })).toBe("/customer");
});
