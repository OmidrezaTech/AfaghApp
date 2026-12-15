import { ApiError, ConnectionError } from "../src/api/client";
import { acknowledgment, classifyOutboxError, operation, retryDelay } from "../src/offline/outbox-rules";

test("queue only accepts valid order and message payloads", () => {
  expect(operation.safeParse({ kind: "payment", orderId: 7 }).success).toBe(false);
  expect(operation.safeParse({ kind: "order", serviceTypeId: null, description: " " }).success).toBe(false);
  expect(operation.safeParse({ kind: "message", orderId: 0, body: "test" }).success).toBe(false);
  expect(operation.parse({ kind: "message", orderId: 7, body: " test " })).toEqual({ kind: "message", orderId: 7, body: "test" });
});

test("retry preserves offline and throttled operations and surfaces server conflicts", () => {
  expect(classifyOutboxError(new ConnectionError()).status).toBe("pending");
  expect(classifyOutboxError(new ApiError(429, "retry", 60))).toMatchObject({ status: "pending", retryAfter: 60 });
  expect(classifyOutboxError(new ApiError(409, "locked"))).toMatchObject({ status: "conflict", message: "locked" });
  expect(classifyOutboxError(new ApiError(403, "denied")).status).toBe("failed");
  expect(retryDelay(1, 0.5)).toBe(2000);
  expect(retryDelay(2, 0.5)).toBe(4000);
  expect(retryDelay(100, 1)).toBe(300_000);
});

test("an acknowledgment requires the operation ID and persisted entity ID", () => {
  expect(acknowledgment.safeParse({ operationId: "wrong", entityId: 4 }).success).toBe(false);
  expect(acknowledgment.safeParse({ operationId: "54c33375-24b1-47de-b677-25295deada24", entityId: 0 }).success).toBe(false);
});
