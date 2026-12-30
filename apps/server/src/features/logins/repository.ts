import type { SavedLogin } from "@edamame/shared/logins"
import { desc, eq } from "drizzle-orm"

import type { Db } from "../../db/client"
import { type LoginRow, logins } from "./table"

export function createLoginsRepository(db: Db) {
  return {
    /** Newest first, without the values. */
    list(): Promise<SavedLogin[]> {
      return db
        .select({
          id: logins.id,
          site: logins.site,
          fields: logins.fields,
          createdAt: logins.createdAt,
          updatedAt: logins.updatedAt,
          lastUsedAt: logins.lastUsedAt,
        })
        .from(logins)
        .orderBy(desc(logins.updatedAt), desc(logins.id))
    },

    /** Everything, for the server's own use. */
    sealed(): Promise<LoginRow[]> {
      return db.select().from(logins)
    },

    async findBySite(site: string): Promise<LoginRow | undefined> {
      const [row] = await db.select().from(logins).where(eq(logins.site, site))
      return row
    },

    /** Takes the place of the one for the same site, if there is one. */
    async save(row: LoginRow): Promise<void> {
      const { fields, sealed, updatedAt } = row
      await db.insert(logins).values(row).onConflictDoUpdate({
        target: logins.site,
        set: { fields, sealed, updatedAt },
      })
    },

    async touch(site: string, at: number): Promise<void> {
      await db
        .update(logins)
        .set({ lastUsedAt: at })
        .where(eq(logins.site, site))
    },

    /** Returns the site it was for. */
    async remove(id: string): Promise<string | undefined> {
      const [row] = await db
        .delete(logins)
        .where(eq(logins.id, id))
        .returning({ site: logins.site })
      return row?.site
    },
  }
}

export type LoginsRepository = ReturnType<typeof createLoginsRepository>
