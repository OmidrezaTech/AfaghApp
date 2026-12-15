import { canOpen, customerLeaseMs, leaseValid, personSchema } from "../src/auth/access";

const staff = personSchema.parse({
  id: 8, role: "support", status: "active", fullName: "", instituteId: null,
  permissions: { dashboard: true, finance: false },
});

test("staff is granted a specific online permission only", () => {
  expect(canOpen(staff, true, ["admin", "support"], "dashboard")).toBe(true);
  expect(canOpen(staff, true, ["admin", "support"], "finance")).toBe(false);
  expect(canOpen(staff, true, ["admin", "support"], "unknown")).toBe(false);
  expect(canOpen(staff, false, ["admin", "support"], "dashboard")).toBe(false);
  expect(canOpen(staff, true, ["customer"])).toBe(false);
});

test("customer route remains available offline for an active account", () => {
  const customer = { ...staff, role: "customer" } as const;
  expect(canOpen(customer, false, ["customer"])).toBe(true);
  expect(canOpen({ ...customer, status: "pending" }, false, ["customer"])).toBe(false);
  expect(canOpen(null, true, ["customer"])).toBe(false);
});

test("lease ends on expiry and refuses a backwards clock", () => {
  expect(leaseValid(10, 9)).toBe(false);
  expect(leaseValid(10, 10 + customerLeaseMs - 1)).toBe(true);
  expect(leaseValid(10, 10 + customerLeaseMs)).toBe(false);
});

test("server identity does not accept a spoofed role or string permissions", () => {
  expect(personSchema.safeParse({ ...staff, role: "owner" }).success).toBe(false);
  expect(personSchema.safeParse({ ...staff, permissions: { finance: "false" } }).success).toBe(false);
});
