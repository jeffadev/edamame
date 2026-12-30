import { sql } from "drizzle-orm"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"

export function createHealthRoutes({ db }: AppDeps) {
  return new Hono().get("/", async (c) => {
    await db.run(sql`select 1`)
    return c.json({ status: "ok" as const })
  })
}
