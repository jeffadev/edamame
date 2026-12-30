import type { Problem } from "@edamame/shared/problems"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import type { ProblemContext } from "./problem"

/** What went wrong lately. A repeat raises the count of the row it has. */
export const problems = sqliteTable(
  "problems",
  {
    id: text().primaryKey(),
    /** The same for every time the same thing goes wrong. */
    fingerprint: text().notNull(),
    firstSeenAt: integer().notNull(),
    lastSeenAt: integer().notNull(),
    count: integer().notNull().default(1),
    source: text().$type<Problem["source"]>().notNull(),
    level: text().$type<Problem["level"]>().notNull(),
    kind: text().notNull(),
    where: text().notNull(),
    errorName: text(),
    message: text(),
    /** The message is our own words. Else it may quote anything. */
    messageIsOurs: integer({ mode: "boolean" }).notNull().default(false),
    stack: text(),
    stderr: text(),
    context: text({ mode: "json" }).$type<ProblemContext>().notNull(),
    peaId: text(),
    turnId: text(),
    sharedAt: integer(),
  },
  (table) => [
    index("problems_fingerprint").on(table.fingerprint, table.firstSeenAt),
    index("problems_last_seen").on(table.lastSeenAt),
  ],
)

export type ProblemRow = typeof problems.$inferSelect
