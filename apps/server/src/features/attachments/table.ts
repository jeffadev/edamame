import type { Attachment } from "@edamame/shared/thread"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** The bytes live in `<data>/uploads/<id>`. */
export const attachments = sqliteTable("attachments", {
  id: text().primaryKey(),
  kind: text().$type<Attachment["kind"]>().notNull(),
  name: text().notNull(),
  mime: text().notNull(),
  size: integer().notNull(),
  createdAt: integer().notNull(),
})

export type AttachmentRow = typeof attachments.$inferSelect
