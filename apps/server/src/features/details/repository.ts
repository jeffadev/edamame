import { asc, eq } from "drizzle-orm"

import type { Db } from "../../db/client"
import { details, type DetailsRow } from "./table"

export function createDetailsRepository(db: Db) {
  return {
    /** First saved first: that is the one to use unless told otherwise. */
    async list(): Promise<DetailsRow[]> {
      return await db
        .select()
        .from(details)
        .orderBy(asc(details.createdAt), asc(details.id))
    },

    async insert(row: DetailsRow): Promise<void> {
      await db.insert(details).values(row)
    },

    async update(
      id: string,
      values: Partial<DetailsRow>,
    ): Promise<DetailsRow | undefined> {
      const [row] = await db
        .update(details)
        .set(values)
        .where(eq(details.id, id))
        .returning()
      return row
    },

    async remove(id: string): Promise<boolean> {
      const gone = await db
        .delete(details)
        .where(eq(details.id, id))
        .returning({ id: details.id })
      return gone.length > 0
    },
  }
}

export type DetailsRepository = ReturnType<typeof createDetailsRepository>
