import type { Memory } from "@edamame/shared/memories"
import { and, asc, count, desc, eq, inArray, max } from "drizzle-orm"

import type { Db } from "../../db/client"
import { memories, type SegmentRow, segments } from "./table"

export function createMemoryRepository(db: Db) {
  return {
    /** Pinned first, then newest. */
    list(peaId: string): Promise<Memory[]> {
      return db
        .select()
        .from(memories)
        .where(eq(memories.peaId, peaId))
        .orderBy(desc(memories.pinned), desc(memories.updatedAt))
    },

    async find(id: string): Promise<Memory | undefined> {
      const [row] = await db.select().from(memories).where(eq(memories.id, id))
      return row
    },

    async insert(memory: Memory): Promise<void> {
      await db.insert(memories).values(memory)
    },

    async update(
      id: string,
      values: Partial<Memory>,
    ): Promise<Memory | undefined> {
      const [row] = await db
        .update(memories)
        .set(values)
        .where(eq(memories.id, id))
        .returning()
      return row
    },

    async remove(id: string): Promise<void> {
      await db.delete(memories).where(eq(memories.id, id))
    },

    async addSegment(segment: SegmentRow): Promise<void> {
      await db.insert(segments).values(segment)
    },

    /** Oldest first, without those already folded into the digest. */
    openSegments(peaId: string): Promise<SegmentRow[]> {
      return db
        .select()
        .from(segments)
        .where(and(eq(segments.peaId, peaId), eq(segments.folded, false)))
        .orderBy(asc(segments.id))
    },

    async segmentStats(peaId: string) {
      const [row] = await db
        .select({ total: count(), latest: max(segments.toAt) })
        .from(segments)
        .where(eq(segments.peaId, peaId))
      return { count: row?.total ?? 0, latest: row?.latest ?? null }
    },

    async markFolded(ids: string[]): Promise<void> {
      await db
        .update(segments)
        .set({ folded: true })
        .where(inArray(segments.id, ids))
    },

    async removeAll(peaId: string): Promise<void> {
      await db.delete(memories).where(eq(memories.peaId, peaId))
      await db.delete(segments).where(eq(segments.peaId, peaId))
    },
  }
}

export type MemoryRepository = ReturnType<typeof createMemoryRepository>
