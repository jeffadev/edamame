import { and, asc, count, eq, sql } from "drizzle-orm"

import type { Db } from "../../db/client"
import { type NewPeaRow, type PeaRow, peas } from "./table"

export function createPeasRepository(db: Db) {
  return {
    list(): Promise<PeaRow[]> {
      return db.select().from(peas).orderBy(asc(peas.createdAt))
    },

    async find(id: string): Promise<PeaRow | undefined> {
      const [row] = await db.select().from(peas).where(eq(peas.id, id))
      return row
    },

    async count(): Promise<number> {
      const [row] = await db.select({ total: count() }).from(peas)
      return row?.total ?? 0
    },

    async insert(values: NewPeaRow): Promise<void> {
      await db.insert(peas).values(values)
    },

    async update(id: string, values: Partial<PeaRow>): Promise<void> {
      await db.update(peas).set(values).where(eq(peas.id, id))
    },

    /** Only applies while the pea is still on the given context segment. */
    async updateSegment(
      id: string,
      epoch: number,
      values: Partial<PeaRow>,
    ): Promise<void> {
      await db
        .update(peas)
        .set(values)
        .where(and(eq(peas.id, id), eq(peas.epoch, epoch)))
    },

    async addUnread(id: string): Promise<void> {
      await db
        .update(peas)
        .set({ unreadCount: sql`${peas.unreadCount} + 1` })
        .where(eq(peas.id, id))
    },

    /** Drops the live segment: the next turn starts a fresh one. */
    async resetSegment(id?: string): Promise<void> {
      await db
        .update(peas)
        .set({
          epoch: sql`${peas.epoch} + 1`,
          sessionId: null,
          segmentPrompt: null,
          contextTokens: 0,
        })
        .where(id === undefined ? undefined : eq(peas.id, id))
    },

    async remove(id: string): Promise<string[]> {
      await db.delete(peas).where(eq(peas.id, id))
      const orphans = await db
        .update(peas)
        .set({ parentId: null })
        .where(eq(peas.parentId, id))
        .returning({ id: peas.id })
      return orphans.map((row) => row.id)
    },
  }
}

export type PeasRepository = ReturnType<typeof createPeasRepository>
