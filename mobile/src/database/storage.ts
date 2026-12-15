import { and, eq, gt } from "drizzle-orm";
import { withDatabase } from "./database";
import { drafts, snapshots } from "./schema";

const maximumSnapshotRows = 100;
const maximumSnapshotSize = 160_000;
const maximumDraftAge = 7 * 24 * 60 * 60 * 1000;

export type Snapshot<T> = { value: T; savedAt: number; cached: boolean };

export async function readSnapshot<T>(scope: string, resource: string): Promise<Snapshot<T> | null> {
  return withDatabase(async ({ orm }) => {
    const [row] = await orm.select().from(snapshots)
      .where(and(eq(snapshots.scope, scope), eq(snapshots.resource, resource), gt(snapshots.expiresAt, Date.now())))
      .limit(1);
    return row ? { value: JSON.parse(row.value) as T, savedAt: row.savedAt, cached: true } : null;
  });
}

export async function saveSnapshot<T>(scope: string, resource: string, data: Snapshot<T>, ttl: number, valid: () => boolean) {
  const value = JSON.stringify(data.value);
  await withDatabase(({ sqlite }) => sqlite.withTransactionAsync(async () => {
    if (!valid()) return;
    await sqlite.runAsync("DELETE FROM snapshots WHERE expires_at <= ?", Date.now());
    if (value.length > maximumSnapshotSize) {
      await sqlite.runAsync("DELETE FROM snapshots WHERE scope = ? AND resource = ?", [scope, resource]);
      return;
    }
    await sqlite.runAsync(
      "INSERT INTO snapshots(scope, resource, value, saved_at, expires_at) VALUES (?, ?, ?, ?, ?) "
      + "ON CONFLICT(scope, resource) DO UPDATE SET value=excluded.value, saved_at=excluded.saved_at, expires_at=excluded.expires_at",
      [scope, resource, value, data.savedAt, data.savedAt + ttl],
    );
    await sqlite.runAsync(
      "DELETE FROM snapshots WHERE rowid IN (SELECT rowid FROM snapshots ORDER BY saved_at DESC, rowid DESC LIMIT -1 OFFSET ?)",
      maximumSnapshotRows,
    );
  }));
}

export async function removeSnapshot(scope: string, resource: string) {
  await withDatabase(async ({ orm }) => {
    await orm.delete(snapshots).where(and(eq(snapshots.scope, scope), eq(snapshots.resource, resource)));
  });
}

export async function readDraft<T>(scope: string, resource: string): Promise<T | null> {
  return withDatabase(async ({ orm }) => {
    const [row] = await orm.select().from(drafts)
      .where(and(eq(drafts.scope, scope), eq(drafts.resource, resource), gt(drafts.savedAt, Date.now() - maximumDraftAge)))
      .limit(1);
    return row ? JSON.parse(row.value) as T : null;
  });
}

export async function saveDraft<T>(scope: string, resource: string, draft: T, valid: () => boolean) {
  const value = JSON.stringify(draft);
  if (value.length > 12_000) throw new Error("پیش‌نویس از حد مجاز طولانی‌تر است.");
  await withDatabase(({ sqlite }) => sqlite.withTransactionAsync(async () => {
    if (!valid()) throw new Error("نشست تغییر کرده است.");
    await sqlite.runAsync("DELETE FROM drafts WHERE saved_at <= ?", Date.now() - maximumDraftAge);
    await sqlite.runAsync(
      "INSERT INTO drafts(scope, resource, value, saved_at) VALUES (?, ?, ?, ?) "
      + "ON CONFLICT(scope,resource) DO UPDATE SET value=excluded.value, saved_at=excluded.saved_at",
      [scope, resource, value, Date.now()],
    );
    await sqlite.runAsync(
      "DELETE FROM drafts WHERE rowid IN (SELECT rowid FROM drafts ORDER BY saved_at DESC, rowid DESC LIMIT -1 OFFSET 100)",
    );
  }));
}

export async function removeDraft(scope: string, resource: string) {
  await withDatabase(async ({ orm }) => {
    await orm.delete(drafts).where(and(eq(drafts.scope, scope), eq(drafts.resource, resource)));
  });
}

export async function purgeAccount(scope: string) {
  await withDatabase(async ({ sqlite }) => {
    await sqlite.withTransactionAsync(async () => {
      await sqlite.runAsync("DELETE FROM snapshots WHERE scope = ?", scope);
      await sqlite.runAsync("DELETE FROM drafts WHERE scope = ?", scope);
    });
    await sqlite.execAsync("PRAGMA wal_checkpoint(TRUNCATE);");
  });
}
