import type { Pea } from "@edamame/shared/peas"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const peas = sqliteTable("peas", {
  id: text().primaryKey(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  tagline: text().notNull().default(""),
  personality: text().notNull().default(""),
  purpose: text().notNull().default(""),
  model: text().$type<Pea["model"]>().notNull(),
  avatarSeed: text().notNull(),
  hue: integer().notNull(),
  parentId: text(),
  createdBy: text().$type<Pea["createdBy"]>().notNull(),
  pinned: integer({ mode: "boolean" }).notNull().default(false),
  unreadCount: integer().notNull().default(0),
  lastMessage: text({ mode: "json" }).$type<Pea["lastMessage"]>(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),

  // Live context segment. The epoch changes whenever the segment is dropped,
  // so a turn that started before that cannot write its session back.
  epoch: integer().notNull().default(0),
  sessionId: text(),
  /** The system prompt is frozen for the life of a segment. */
  segmentPrompt: text(),
  contextTokens: integer().notNull().default(0),
  /** Everything up to this seq is covered by segment summaries. */
  summarizedThroughSeq: integer().notNull().default(0),
  digest: text().notNull().default(""),
  lastTurnAt: integer().notNull().default(0),
})

export type PeaRow = typeof peas.$inferSelect
export type NewPeaRow = typeof peas.$inferInsert
