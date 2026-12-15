import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrations } from "../src/database/migrations.ts";

const folder = mkdtempSync(join(tmpdir(), "afagh-outbox-"));
const file = join(folder, "queue.sqlite");
const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys=ON");
for (const migration of migrations) {
  db.exec("BEGIN");
  try {
    db.exec(migration.sql);
    db.exec("PRAGMA user_version = " + migration.version);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 2);
db.prepare("INSERT INTO drafts(scope,resource,value,saved_at) VALUES (?,?,?,?)").run("a", "new", "one", 1);
db.prepare("INSERT INTO drafts(scope,resource,value,saved_at) VALUES (?,?,?,?)").run("b", "new", "two", 1);
assert.throws(() => db.prepare("INSERT INTO drafts(scope,resource,value,saved_at) VALUES (?,?,?,?)").run("a", "new", "duplicate", 2));
assert.equal(db.prepare("SELECT value FROM drafts WHERE scope=? AND resource=?").get("b", "new")?.value, "two");
db.prepare("INSERT INTO snapshots(scope,resource,value,saved_at,expires_at) VALUES (?,?,?,?,?)").run("a", "x", "expired", 1, 2);
assert.equal(db.prepare("SELECT count(*) AS total FROM snapshots WHERE expires_at > ?").get(2)?.total, 0);
assert.equal(db.prepare("SELECT count(*) AS total FROM sqlite_master WHERE type='index' AND name IN ('snapshots_expiry','snapshots_recency','drafts_retention')").get()?.total, 3);
const insert = db.prepare("INSERT INTO outbox(scope,operation_id,kind,resource,payload,status,available_at,created_at) VALUES (?,?,'order','order:new','{}',?,1,1)");
insert.run("a", "operation", "pending");
insert.run("b", "operation", "pending");
assert.throws(() => insert.run("a", "operation", "pending"));
assert.throws(() => insert.run("a", "other", "unknown"));
assert.equal(db.prepare("SELECT count(*) AS total FROM outbox WHERE scope = 'a'").get()?.total, 1);
db.exec("BEGIN");
db.prepare("DELETE FROM drafts WHERE scope = 'a' AND resource = 'new'").run();
insert.run("a", "rolled-back", "pending");
db.exec("ROLLBACK");
db.close();
const restored = new DatabaseSync(file);
assert.equal(restored.prepare("SELECT status FROM outbox WHERE scope = 'a' AND operation_id = 'operation'").get()?.status, "pending");
assert.equal(restored.prepare("SELECT operation_id FROM outbox WHERE operation_id = 'rolled-back'").get(), undefined);
assert.equal(restored.prepare("SELECT value FROM drafts WHERE scope = 'a' AND resource = 'new'").get()?.value, "one");
restored.close();
unlinkSync(file);
rmdirSync(folder);
console.info("SQLite migrations 001–002, scope isolation, transaction rollback, reopening a persistent outbox and indexes passed.");
