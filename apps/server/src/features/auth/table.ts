import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** Signed-in browsers. Only hashes are stored. */
export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text().primaryKey(),
  /** Changing the passcode signs every browser out. */
  passcodeHash: text().notNull(),
  createdAt: integer().notNull(),
})
