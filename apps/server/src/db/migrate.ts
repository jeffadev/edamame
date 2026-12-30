import { resolve } from "node:path"

import { migrate } from "drizzle-orm/libsql/migrator"

import type { Db } from "./client"

const migrationsFolder = resolve(import.meta.dir, "../../drizzle")

export async function runMigrations(db: Db) {
  await migrate(db, { migrationsFolder })
}
