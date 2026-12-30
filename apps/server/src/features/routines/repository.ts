import { and, asc, eq, lte } from "drizzle-orm"

import type { Db } from "../../db/client"
import { type RoutineRow, routines } from "./table"

export function createRoutinesRepository(db: Db) {
  return {
    list(peaId?: string): Promise<RoutineRow[]> {
      return db
        .select()
        .from(routines)
        .where(peaId === undefined ? undefined : eq(routines.peaId, peaId))
        .orderBy(asc(routines.createdAt))
    },

    async find(id: string): Promise<RoutineRow | undefined> {
      const [row] = await db.select().from(routines).where(eq(routines.id, id))
      return row
    },

    due(now: number): Promise<RoutineRow[]> {
      return db
        .select()
        .from(routines)
        .where(and(eq(routines.enabled, true), lte(routines.nextRunAt, now)))
        .orderBy(asc(routines.nextRunAt))
    },

    async insert(row: RoutineRow): Promise<void> {
      await db.insert(routines).values(row)
    },

    async update(
      id: string,
      values: Partial<RoutineRow>,
    ): Promise<RoutineRow | undefined> {
      const [row] = await db
        .update(routines)
        .set(values)
        .where(eq(routines.id, id))
        .returning()
      return row
    },

    async remove(id: string): Promise<void> {
      await db.delete(routines).where(eq(routines.id, id))
    },

    async removeAll(peaId: string): Promise<string[]> {
      const rows = await db
        .delete(routines)
        .where(eq(routines.peaId, peaId))
        .returning({ id: routines.id })
      return rows.map((row) => row.id)
    },
  }
}

export type RoutinesRepository = ReturnType<typeof createRoutinesRepository>
