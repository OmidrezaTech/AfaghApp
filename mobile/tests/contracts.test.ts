import { resolveApiOrigin, publicLink } from "../src/api/config";
import { asciiDigits, date, iranianPhone, money, positiveId, searchText } from "../src/core/format";
import { messageHistory, orderSummary } from "../src/features/orders/contracts";

test("API origin only permits production HTTPS and local development cleartext", () => {
  expect(resolveApiOrigin("http://10.0.2.2:8000", "production")).toBeNull();
  expect(resolveApiOrigin("http://10.0.2.2:8000/api/", "test")).toBe("http://10.0.2.2:8000");
  expect(resolveApiOrigin("http://outside.example", "development")).toBeNull();
  expect(resolveApiOrigin("https://staff@outside.example", "production")).toBeNull();
  expect(resolveApiOrigin("https://outside.example/misc", "production")).toBeNull();
  expect(resolveApiOrigin("https://outside.example/", "production")).toBe("https://outside.example");
  expect(publicLink("javascript:alert(1)")).toBeNull();
  expect(publicLink("file:///data/local")).toBeNull();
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

test("offline order and history projections omit attachment payloads", () => {
  expect(orderSummary({
    id: 3, customerId: 5, operatorId: null, status: "created", title: "خدمت",
    description: "private memo", amount: 12, createdAt: null,
  })).toEqual({ id: 3, customerId: 5, operatorId: null, status: "created", title: "خدمت", createdAt: null });
  const first = { id: 1, senderId: 5, kind: "file", body: "private attachment", createdAt: null };
  const second = { id: 2, senderId: 3, kind: "text", body: "message", createdAt: null };
  expect(messageHistory([second, first, second])).toEqual([{ ...first, body: "" }, second]);
});
