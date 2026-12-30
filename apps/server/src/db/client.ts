import { createClient } from "@libsql/client"
import { sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/libsql"

export function createDb(url: string) {
  return drizzle({ client: createClient({ url }), casing: "snake_case" })
}

export type Db = ReturnType<typeof createDb>

export async function configureDb(db: Db) {
  await db.run(sql`pragma journal_mode = wal`)
  await db.run(sql`pragma synchronous = normal`)
  await db.run(sql`pragma busy_timeout = 5000`)
}
