import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  min,
  ne,
  type SQL,
  sql,
} from "drizzle-orm"

import type { Db } from "../../db/client"
import { type NewThreadRow, threadItems, type ThreadRow } from "./table"

export interface SearchRow {
  seq: number
  id: string
  peaId: string
  role: "user" | "pea"
  snippet: string
  createdAt: number
}

const SNIPPET_TOKENS = 24

export function createThreadRepository(db: Db) {
  const isMessage = eq(threadItems.type, "message")

  async function newest(where: SQL | undefined, limit: number) {
    const rows = await db
      .select()
      .from(threadItems)
      .where(where)
      .orderBy(desc(threadItems.seq))
      .limit(limit)
    return rows.reverse()
  }

  return {
    async insert(values: NewThreadRow): Promise<ThreadRow> {
      const [row] = await db.insert(threadItems).values(values).returning()
      if (!row) {
        throw new Error("Insert returned no row")
      }
      return row
    },

    async find(id: string): Promise<ThreadRow | undefined> {
      const [row] = await db
        .select()
        .from(threadItems)
        .where(eq(threadItems.id, id))
      return row
    },

    async update(
      id: string,
      values: Partial<NewThreadRow>,
    ): Promise<ThreadRow | undefined> {
      const [row] = await db
        .update(threadItems)
        .set(values)
        .where(eq(threadItems.id, id))
        .returning()
      return row
    },

    /** Nothing is returned when it was done before. */
    async markHelpDone(id: string, at: number): Promise<ThreadRow | undefined> {
      const [row] = await db
        .update(threadItems)
        .set({ helpDoneAt: at })
        .where(and(eq(threadItems.id, id), isNull(threadItems.helpDoneAt)))
        .returning()
      return row
    },

    /** Ascending; the newest `limit` items older than `before`. */
    page(peaId: string, before: number | undefined, limit: number) {
      return newest(
        and(
          eq(threadItems.peaId, peaId),
          before === undefined ? undefined : lt(threadItems.seq, before),
        ),
        limit,
      )
    },

    since(peaId: string, afterSeq: number, limit: number) {
      return newest(
        and(eq(threadItems.peaId, peaId), gt(threadItems.seq, afterSeq)),
        limit,
      )
    },

    undelivered(peaId?: string): Promise<ThreadRow[]> {
      return db
        .select()
        .from(threadItems)
        .where(
          and(
            peaId === undefined ? undefined : eq(threadItems.peaId, peaId),
            isMessage,
            eq(threadItems.role, "user"),
            isNull(threadItems.deliveredAt),
          ),
        )
        .orderBy(asc(threadItems.seq))
    },

    async markDelivered(ids: string[], at: number | null): Promise<void> {
      await db
        .update(threadItems)
        .set({ deliveredAt: at })
        .where(inArray(threadItems.id, ids))
    },

    /** Items a crash left unfinished. */
    async closeLeftovers(): Promise<void> {
      await db
        .delete(threadItems)
        .where(
          and(eq(threadItems.status, "streaming"), eq(threadItems.text, "")),
        )
      await db
        .update(threadItems)
        .set({ status: "stopped" })
        .where(eq(threadItems.status, "streaming"))
      await db
        .update(threadItems)
        .set({ status: "error", outputPreview: "Interrupted by a restart" })
        .where(eq(threadItems.status, "running"))
    },

    async latestItem(peaId: string) {
      return (await newest(eq(threadItems.peaId, peaId), 1))[0]
    },

    async latestMessage(peaId: string, role: "user" | "pea") {
      const rows = await newest(
        and(
          eq(threadItems.peaId, peaId),
          isMessage,
          eq(threadItems.role, role),
        ),
        1,
      )
      return rows[0]
    },

    async stats(peaId: string) {
      const [row] = await db
        .select({ total: count(), first: min(threadItems.createdAt) })
        .from(threadItems)
        .where(
          and(
            eq(threadItems.peaId, peaId),
            isMessage,
            ne(threadItems.role, "system"),
          ),
        )
      return { messageCount: row?.total ?? 0, firstAt: row?.first ?? null }
    },

    search(match: string, peaId: string | undefined, limit: number) {
      const onePea = peaId === undefined ? sql`` : sql`and t.pea_id = ${peaId}`
      return db.all<SearchRow>(sql`
        select t.seq as seq, t.id as id, t.pea_id as "peaId", t.role as role,
          t.created_at as "createdAt",
          snippet(messages_fts, 0, '<mark>', '</mark>', '…', ${sql.raw(String(SNIPPET_TOKENS))}) as snippet
        from messages_fts
        join thread_items t on t.seq = messages_fts.rowid
        where messages_fts match ${match} ${onePea}
        order by bm25(messages_fts), t.seq desc
        limit ${limit}
      `)
    },

    /** Returns the ids of the attachments that were in the thread. */
    async removeAll(peaId: string): Promise<string[]> {
      const rows = await db
        .delete(threadItems)
        .where(eq(threadItems.peaId, peaId))
        .returning({
          attachments: threadItems.attachments,
          imageUrl: threadItems.imageUrl,
        })
      return rows.flatMap((row) => [
        ...row.attachments.map((file) => file.id),
        ...(row.imageUrl?.split("/").slice(-1) ?? []),
      ])
    },
  }
}

export type ThreadRepository = ReturnType<typeof createThreadRepository>
