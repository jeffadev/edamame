import type { LoginField } from "@edamame/shared/logins"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** Logins the user chose to keep, one per site, shared by all peas. */
export const logins = sqliteTable("logins", {
  id: text().primaryKey(),
  site: text().notNull().unique(),
  fields: text({ mode: "json" }).$type<LoginField[]>().notNull(),
  /** The values, readable only with the key in the data folder. */
  sealed: text().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  lastUsedAt: integer(),
})

export type LoginRow = typeof logins.$inferSelect
