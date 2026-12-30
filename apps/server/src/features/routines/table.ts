import type { Routine, RoutineSchedule } from "@edamame/shared/routines"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const routines = sqliteTable(
  "routines",
  {
    id: text().primaryKey(),
    peaId: text().notNull(),
    title: text().notNull(),
    prompt: text().notNull(),
    schedule: text({ mode: "json" }).$type<RoutineSchedule>().notNull(),
    enabled: integer({ mode: "boolean" }).notNull().default(true),
    createdBy: text().$type<Routine["createdBy"]>().notNull(),
    lastRunAt: integer(),
    lastStatus: text().$type<Routine["lastStatus"]>(),
    nextRunAt: integer(),
    runCount: integer().notNull().default(0),
    createdAt: integer().notNull(),
  },
  (table) => [index("routines_next_run").on(table.nextRunAt)],
)

export type RoutineRow = typeof routines.$inferSelect
