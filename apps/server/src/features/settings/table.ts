import type { Settings } from "@edamame/shared/settings"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** A single row (id 1). Null means "use the default". */
export const settings = sqliteTable("settings", {
  id: integer().primaryKey(),
  userName: text(),
  timezone: text(),
  defaultModel: text().$type<Settings["defaultModel"]>(),
  /** Set once the very first pea exists, so it is never re-created. */
  firstPeaDone: integer({ mode: "boolean" }).notNull().default(false),
  /** The prompt rules the live conversations were started under. */
  promptVersion: integer().notNull().default(0),
  shareDiagnostics: integer({ mode: "boolean" }).notNull().default(false),
  /** A random id for shared reports. There is one only while they are shared. */
  installId: text(),
  /** Nothing from before this is ever shared. */
  sharingSince: integer(),
})
