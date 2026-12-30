import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** Payment cards, shared by all peas. */
export const cards = sqliteTable("cards", {
  id: text().primaryKey(),
  label: text().notNull(),
  brand: text().notNull(),
  last4: text().notNull(),
  expMonth: integer().notNull(),
  expYear: integer().notNull(),
  asksFirst: integer({ mode: "boolean" }).notNull().default(true),
  sites: text({ mode: "json" }).$type<string[]>().notNull().default([]),
  /** Number, holder, code and postcode, readable only with the vault's key. */
  sealed: text().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  lastUsedAt: integer(),
})

export type CardRow = typeof cards.$inferSelect
