import type { Approval } from "@edamame/shared/approvals"
import type { LoginRequest } from "@edamame/shared/logins"
import type {
  Activity,
  Attachment,
  Find,
  Message,
  Reaction,
} from "@edamame/shared/thread"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** Messages and activities share one table so they share one `seq`. */
export const threadItems = sqliteTable(
  "thread_items",
  {
    seq: integer().primaryKey({ autoIncrement: true }),
    id: text().notNull().unique(),
    peaId: text().notNull(),
    type: text({ enum: ["message", "activity"] }).notNull(),
    turnId: text(),
    status: text().$type<Message["status"] | Activity["status"]>().notNull(),
    createdAt: integer().notNull(),

    // Messages
    role: text().$type<Message["role"]>(),
    text: text().notNull().default(""),
    attachments: text({ mode: "json" })
      .$type<Attachment[]>()
      .notNull()
      .default([]),
    reactions: text({ mode: "json" }).$type<Reaction[]>().notNull().default([]),
    noteKind: text().$type<Message["noteKind"]>(),
    /** User messages only: when a turn picked it up. */
    deliveredAt: integer(),
    /** "needs_help" only: when the user handed the screen back. */
    helpDoneAt: integer(),
    /** "needs_login" only. Never holds what was typed in. */
    login: text({ mode: "json" }).$type<LoginRequest>(),
    /** "needs_approval" only. */
    approval: text({ mode: "json" }).$type<Approval>(),
    /** Pea messages only: things to choose from. */
    finds: text({ mode: "json" }).$type<Find[]>(),

    // Activities
    kind: text().$type<Activity["kind"]>(),
    tool: text(),
    title: text(),
    input: text({ mode: "json" }).$type<unknown>(),
    outputPreview: text(),
    imageUrl: text(),
    endedAt: integer(),
  },
  (table) => [index("thread_items_pea_seq").on(table.peaId, table.seq)],
)

export type ThreadRow = typeof threadItems.$inferSelect
export type NewThreadRow = typeof threadItems.$inferInsert
