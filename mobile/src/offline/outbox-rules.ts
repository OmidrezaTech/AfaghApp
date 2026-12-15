import { z } from "zod";
import { ApiError, ConnectionError } from "@/api/client";

export const operation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("order"), serviceTypeId: z.number().int().positive().nullable(), description: z.string().trim().max(3000) })
    .refine((value) => value.serviceTypeId !== null || !!value.description, "خدمت یا توضیح درخواست را وارد کنید."),
  z.object({ kind: z.literal("message"), orderId: z.number().int().positive(), body: z.string().trim().min(1).max(3000) }),
]);

export const acknowledgment = z.object({ operationId: z.uuid(), entityId: z.number().int().positive() });
export type Operation = z.infer<typeof operation>;
export type Status = "pending" | "failed" | "conflict" | "applied";

export function retryDelay(attempts: number, jitter = Math.random()): number {
  const base = Math.min(300_000, 2_000 * (2 ** Math.max(0, Math.min(10, attempts - 1))));
  return Math.min(300_000, Math.round(base * (0.8 + jitter * 0.4)));
}

export function classifyOutboxError(error: unknown): {
  status: Exclude<Status, "applied">;
  message: string;
  retryAfter?: number;
} {
  if (error instanceof ConnectionError) return { status: "pending", message: "در انتظار اتصال دوباره" };
  if (error instanceof ApiError) {
    if (error.status === 401) return { status: "pending", message: "در انتظار تأیید نشست" };
    if (error.status === 408 || error.status === 429 || error.status >= 500) {
      return { status: "pending", message: "سرور هنوز دریافت عملیات را تأیید نکرده است", retryAfter: error.retryAfter ?? undefined };
    }
    if ([400, 403, 404, 410, 422].includes(error.status)) return { status: "failed", message: error.message };
    if (error.status === 409) return { status: "conflict", message: error.message };
  }
  return { status: "failed", message: "تأیید سرور معتبر نبود. وضعیت را بررسی کنید و دوباره تلاش کنید." };
}
