export const migrations = [
  {
    version: 1,
    sql: [
      "CREATE TABLE snapshots (scope TEXT NOT NULL, resource TEXT NOT NULL, value TEXT NOT NULL, saved_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY (scope, resource));",
      "CREATE INDEX snapshots_expiry ON snapshots(expires_at);",
      "CREATE INDEX snapshots_recency ON snapshots(saved_at);",
      "CREATE TABLE drafts (scope TEXT NOT NULL, resource TEXT NOT NULL, value TEXT NOT NULL, saved_at INTEGER NOT NULL, PRIMARY KEY (scope, resource));",
      "CREATE INDEX drafts_retention ON drafts(saved_at);",
    ].join("\n"),
  },
  {
    version: 2,
    sql: [
      "CREATE TABLE outbox (scope TEXT NOT NULL, operation_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('order', 'message')), resource TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending', 'failed', 'conflict', 'applied')), attempts INTEGER NOT NULL DEFAULT 0, available_at INTEGER NOT NULL, created_at INTEGER NOT NULL, entity_id INTEGER, error TEXT, PRIMARY KEY (scope, operation_id));",
      "CREATE INDEX outbox_due ON outbox(scope, status, available_at, created_at);",
    ].join("\n"),
  },
] as const;
