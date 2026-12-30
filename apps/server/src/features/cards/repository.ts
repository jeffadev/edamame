import type { SavedCard } from "@edamame/shared/cards"
import { desc, eq } from "drizzle-orm"

import type { Db } from "../../db/client"
import { type CardRow, cards } from "./table"

function toSavedCard({ sealed: _, ...card }: CardRow): SavedCard {
  return card
}

export function createCardsRepository(db: Db) {
  return {
    /** Last used first, without what is sealed. */
    async list(): Promise<SavedCard[]> {
      const rows = await db
        .select()
        .from(cards)
        .orderBy(desc(cards.lastUsedAt), desc(cards.createdAt), desc(cards.id))
      return rows.map(toSavedCard)
    },

    async find(id: string): Promise<CardRow | undefined> {
      const [row] = await db.select().from(cards).where(eq(cards.id, id))
      return row
    },

    async insert(row: CardRow): Promise<SavedCard> {
      await db.insert(cards).values(row)
      return toSavedCard(row)
    },

    async update(
      id: string,
      values: Partial<CardRow>,
    ): Promise<SavedCard | undefined> {
      const [row] = await db
        .update(cards)
        .set(values)
        .where(eq(cards.id, id))
        .returning()
      return row && toSavedCard(row)
    },

    async remove(id: string): Promise<boolean> {
      const gone = await db
        .delete(cards)
        .where(eq(cards.id, id))
        .returning({ id: cards.id })
      return gone.length > 0
    },
  }
}

export type CardsRepository = ReturnType<typeof createCardsRepository>
