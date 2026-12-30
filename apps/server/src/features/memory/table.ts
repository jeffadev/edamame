import type { Memory } from "@edamame/shared/memories"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const memories = sqliteTable(
  "memories",
  {
    id: text().primaryKey(),
    peaId: text().notNull(),
    text: text().notNull(),
    kind: text().$type<Memory["kind"]>().notNull(),
    pinned: integer({ mode: "boolean" }).notNull().default(false),
    source: text().$type<Memory["source"]>().notNull(),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [index("memories_pea").on(table.peaId)],
)

/** One row per retired context segment. */
export const segments = sqliteTable(
  "segments",
  {
    id: text().primaryKey(),
    peaId: text().notNull(),
    text: text().notNull(),
    fromAt: integer().notNull(),
    toAt: integer().notNull(),
    /** Folded into the pea's digest, so no longer shown on its own. */
    folded: integer({ mode: "boolean" }).notNull().default(false),
  },
  (table) => [index("segments_pea").on(table.peaId)],
)

export type SegmentRow = typeof segments.$inferSelect
