import type { ComputerCommand } from "@edamame/shared/computer"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const computerCommands = sqliteTable(
  "computer_commands",
  {
    id: text().primaryKey(),
    peaId: text().notNull(),
    peaName: text().notNull(),
    hue: integer().notNull(),
    command: text().notNull(),
    cwd: text().notNull(),
    status: text().$type<ComputerCommand["status"]>().notNull(),
    exitCode: integer(),
    durationMs: integer(),
    outputPreview: text().notNull().default(""),
    startedAt: integer().notNull(),
  },
  (table) => [index("computer_commands_pea").on(table.peaId)],
)
