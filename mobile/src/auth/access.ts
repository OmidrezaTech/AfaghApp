import { z } from "zod";

const role = z.enum(["customer", "operator", "institute_manager", "support", "admin"]);
const status = z.enum(["active", "pending", "suspended", "rejected"]);

export const personSchema = z.object({
  id: z.number().int().positive(),
  fullName: z.string(),
  role,
  status,
  instituteId: z.number().int().positive().nullable(),
  permissions: z.record(z.string(), z.boolean()).default({}),
});

export type Person = z.infer<typeof personSchema>;
export type Role = z.infer<typeof role>;
export const customerLeaseMs = 8 * 60 * 60 * 1000;

export function canOpen(
  user: Person | null,
  verifiedOnline: boolean,
  roles: readonly Role[],
  permission?: string,
): boolean {
  if (!user || user.status !== "active" || !roles.includes(user.role)) return false;
  if (!verifiedOnline && user.role !== "customer") return false;
  if (!permission) return true;
  return verifiedOnline && (user.role === "admin" || (user.role === "support" && user.permissions[permission] === true));
}

export function leaseValid(verifiedAt: number, now = Date.now()): boolean {
  const age = now - verifiedAt;
  return age >= 0 && age < customerLeaseMs;
}
