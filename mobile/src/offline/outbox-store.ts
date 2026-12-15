import { randomUUID } from "expo-crypto";
import { apiOrigin } from "@/api/config";
import { useSession } from "@/auth/session";
import { withDatabase } from "@/database/database";
import { operation, type Operation, type Status } from "./outbox-rules";

const maximumPending = 100;
const retention = 7 * 24 * 60 * 60 * 1000;

export type OutboxRow = {
  operation_id: string;
  kind: Operation["kind"];
  resource: string;
  payload: string;
  status: Status;
  attempts: number;
  available_at: number;
  created_at: number;
  entity_id: number | null;
  error: string | null;
};

function ownerScope(scope: string) {
  const session = useSession.getState();
  const user = session.user;
  if (!apiOrigin || session.scope !== scope || user?.status !== "active") {
    throw new Error("نشست تغییر کرده است.");
  }
  return JSON.stringify([apiOrigin, user.id, user.instituteId, user.role]);
}

export async function enqueue(scope: string, value: Operation) {
  const payload = operation.parse(value);
  const operationId = randomUUID();
  const resource = payload.kind === "order" ? "order:new" : "message:" + payload.orderId;
  const timestamp = Date.now();
  await withDatabase(({ sqlite }) => sqlite.withTransactionAsync(async () => {
    const owner = ownerScope(scope);
    if (payload.kind === "order" && useSession.getState().user?.role !== "customer") {
      throw new Error("ثبت درخواست فقط برای مشتری فعال است.");
    }
    await sqlite.runAsync("DELETE FROM outbox WHERE scope = ? AND status = 'applied' AND created_at < ?", [owner, timestamp - retention]);
    const count = await sqlite.getFirstAsync<{ total: number }>(
      "SELECT count(*) AS total FROM outbox WHERE scope = ? AND status != 'applied'", owner,
    );
    if ((count?.total ?? 0) >= maximumPending) throw new Error("صف ارسال پر است. ابتدا درخواست‌های قبلی را بررسی کنید.");
    await sqlite.runAsync(
      "INSERT INTO outbox(scope,operation_id,kind,resource,payload,status,available_at,created_at) VALUES (?,?,?,?,?,'pending',?,?)",
      [owner, operationId, payload.kind, resource, JSON.stringify(payload), timestamp, timestamp],
    );
    await sqlite.runAsync("DELETE FROM drafts WHERE scope = ? AND resource = ?", [scope, resource]);
  }));
  return operationId;
}

export function listOutbox(scope: string) {
  return withDatabase(({ sqlite }) => {
    const owner = ownerScope(scope);
    return sqlite.getAllAsync<OutboxRow>("SELECT * FROM outbox WHERE scope = ? ORDER BY status = 'applied', created_at DESC, rowid DESC LIMIT 200", owner);
  });
}

export function nextOutbox(scope: string) {
  return withDatabase(({ sqlite }) => {
    const owner = ownerScope(scope);
    return sqlite.getFirstAsync<OutboxRow>(
      "SELECT operation.* FROM outbox AS operation WHERE operation.scope = ? AND operation.status = 'pending' "
      + "AND NOT EXISTS (SELECT 1 FROM outbox AS previous WHERE previous.scope = operation.scope "
      + "AND previous.resource = operation.resource AND previous.status = 'pending' AND previous.rowid < operation.rowid "
      + "AND operation.kind = 'message') "
      + "ORDER BY operation.available_at, operation.rowid LIMIT 1", owner,
    );
  });
}

export function finishOutbox(scope: string, row: OutboxRow, status: Status, availableAt: number, error: string | null, id: number | null) {
  return withDatabase(({ sqlite }) => {
    const owner = ownerScope(scope);
    return sqlite.runAsync(
      "UPDATE outbox SET status = ?, attempts = attempts + 1, available_at = ?, error = ?, entity_id = ?, "
      + "payload = CASE WHEN ? = 'applied' THEN '{}' ELSE payload END "
      + "WHERE scope = ? AND operation_id = ? AND status = 'pending'",
      [status, availableAt, error, id, status, owner, row.operation_id],
    );
  });
}

export function retryOutbox(scope: string, id: string) {
  return withDatabase(({ sqlite }) => {
    const owner = ownerScope(scope);
    return sqlite.runAsync(
      "UPDATE outbox SET status = 'pending', available_at = ?, error = NULL WHERE scope = ? AND operation_id = ? AND status IN ('failed', 'conflict')",
      [Date.now(), owner, id],
    );
  });
}

export function discardOutbox(scope: string, id: string) {
  return withDatabase(({ sqlite }) => {
    const owner = ownerScope(scope);
    return sqlite.runAsync("DELETE FROM outbox WHERE scope = ? AND operation_id = ? AND status IN ('failed', 'conflict', 'applied')", [owner, id]);
  });
}
