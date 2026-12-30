import { and, count, desc, eq, gt, lt, notInArray, sql } from "drizzle-orm"

import type { Db } from "../../db/client"
import { type ProblemRow, problems } from "./table"

const KEEP_PROBLEMS = 500
const KEEP_MS = 30 * 24 * 60 * 60_000

export function createProblemsRepository(db: Db) {
  return {
    /** Newest first. */
    list(limit: number): Promise<ProblemRow[]> {
      return db
        .select()
        .from(problems)
        .orderBy(desc(problems.lastSeenAt), desc(problems.id))
        .limit(limit)
    },

    /** The row that a repeat belongs to, if it began after `since`. */
    async findSince(fingerprint: string, since: number) {
      const [found] = await db
        .select({ id: problems.id })
        .from(problems)
        .where(
          and(
            eq(problems.fingerprint, fingerprint),
            gt(problems.firstSeenAt, since),
          ),
        )
        .orderBy(desc(problems.firstSeenAt))
        .limit(1)
      return found
    },

    async insert(row: ProblemRow): Promise<void> {
      await db.insert(problems).values(row)
    },

    async repeat(id: string, at: number): Promise<void> {
      await db
        .update(problems)
        .set({ count: sql`${problems.count} + 1`, lastSeenAt: at })
        .where(eq(problems.id, id))
    },

    async markShared(id: string, at: number): Promise<void> {
      await db.update(problems).set({ sharedAt: at }).where(eq(problems.id, id))
    },

    async sharedSince(since: number): Promise<number> {
      const [found] = await db
        .select({ total: count() })
        .from(problems)
        .where(gt(problems.sharedAt, since))
      return found?.total ?? 0
    },

    async clear(): Promise<void> {
      await db.delete(problems)
    },

    /** Drops what is old, and the oldest when there are too many. */
    async tidy(now: number): Promise<void> {
      await db.delete(problems).where(lt(problems.lastSeenAt, now - KEEP_MS))
      const keep = db
        .select({ id: problems.id })
        .from(problems)
        .orderBy(desc(problems.lastSeenAt), desc(problems.id))
        .limit(KEEP_PROBLEMS)
      await db.delete(problems).where(notInArray(problems.id, keep))
    },
  }
}

export type ProblemsRepository = ReturnType<typeof createProblemsRepository>
