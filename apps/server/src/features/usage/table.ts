import type { UsageSummary } from "@edamame/shared/usage"
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core"

/** One model request that went through the proxy. Outlives its pea. */
export const usageEvents = sqliteTable(
  "usage_events",
  {
    id: text().primaryKey(),
    peaId: text().notNull(),
    peaName: text().notNull(),
    hue: integer().notNull(),
    turnId: text().notNull(),
    kind: text().$type<UsageSummary["byKind"][number]["kind"]>().notNull(),
    model: text().notNull(),
    inputTokens: integer().notNull(),
    outputTokens: integer().notNull(),
    cacheReadTokens: integer().notNull(),
    cacheWriteTokens: integer().notNull(),
    estCostUsd: real().notNull(),
    durationMs: integer().notNull(),
    /** HTTP status, or 499 when the caller hung up mid-response. */
    status: integer().notNull(),
    createdAt: integer().notNull(),
  },
  (table) => [index("usage_events_created").on(table.createdAt)],
)

export type UsageEventRow = typeof usageEvents.$inferSelect
