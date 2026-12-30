import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** Names and addresses for forms, shared by all peas. */
export const details = sqliteTable("details", {
  id: text().primaryKey(),
  label: text().notNull(),
  /** Everything but the label, readable only with the vault's key. */
  sealed: text().notNull(),
  /** Where they were filled in, so where pictures have to hide them. */
  sites: text({ mode: "json" }).$type<string[]>().notNull().default([]),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
})

export type DetailsRow = typeof details.$inferSelect
