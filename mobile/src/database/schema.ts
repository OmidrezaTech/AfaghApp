import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const snapshots = sqliteTable("snapshots", {
  scope: text("scope").notNull(),
  resource: text("resource").notNull(),
  value: text("value").notNull(),
  savedAt: integer("saved_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [primaryKey({ columns: [table.scope, table.resource] })]);

export const drafts = sqliteTable("drafts", {
  scope: text("scope").notNull(),
  resource: text("resource").notNull(),
  value: text("value").notNull(),
  savedAt: integer("saved_at").notNull(),
}, (table) => [primaryKey({ columns: [table.scope, table.resource] })]);
