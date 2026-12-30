import type { Approval } from "@edamame/shared/approvals"
import { cardBrand, cardDigits, type SavedCard } from "@edamame/shared/cards"

import { ApiError } from "@/lib/api/api-error"
import type { EdamameApi } from "@/lib/api/types"

import type { Step } from "./scripts"
import { nextId } from "./thread-builder"
import type { MockTurns } from "./turns"
import { type MockWorld, notFound } from "./world"

type Handlers = Pick<
  EdamameApi,
  "answerApproval" | "cards" | "addCard" | "updateCard" | "deleteCard"
>

const AFTER_PURCHASE: Step[] = [
  { type: "say", text: "ordered! they’ll be here Thursday" },
]
const AFTER_YES: Step[] = [{ type: "say", text: "done!" }]
const AFTER_NO: Step[] = [{ type: "say", text: "ok, leaving it" }]

export function cardHandlers(
  world: MockWorld,
  turns: MockTurns,
  respond: <T>(work: () => T) => Promise<T>,
): Handlers {
  function requireCard(cardId: string | undefined) {
    const card = world.cards.find(({ id }) => id === cardId)
    if (!card) {
      throw notFound("card")
    }
    return card
  }

  function putCard(card: SavedCard) {
    const others = world.cards.filter(({ id }) => id !== card.id)
    world.cards = [card, ...others]
    return card
  }

  function decided(
    approval: Approval,
    { cardId, always = false }: { cardId?: string; always?: boolean },
  ): Approval {
    if (approval.kind === "action") {
      return approval
    }
    const card = requireCard(cardId)
    if (always) {
      putCard({ ...card, sites: [...card.sites, approval.site] })
    }
    return { ...approval, card: card.label, always }
  }

  return {
    answerApproval: (messageId, { allow, ...choice }) =>
      respond(() => {
        const { peaId, item } = world.findMessage(messageId)
        const { approval } = item.message
        if (approval?.status !== "waiting") {
          throw new ApiError(409, "already_answered", "That’s been answered.")
        }
        const answered: Approval = {
          ...(allow ? decided(approval, choice) : approval),
          status: allow ? "allowed" : "denied",
          answeredAt: Date.now(),
        }
        const message = { ...item.message, approval: answered }
        const updated = { ...item, message }
        world.putItem(peaId, updated)
        const afterYes =
          approval.kind === "purchase" ? AFTER_PURCHASE : AFTER_YES
        turns.play(peaId, allow ? afterYes : AFTER_NO)
        return updated
      }),
    cards: () => respond(() => world.cards),
    // The number goes no further than this, even in the demo.
    addCard: ({ label, number, expMonth, expYear }) =>
      respond(() => {
        const brand = cardBrand(number)
        const now = Date.now()
        return putCard({
          id: nextId("card"),
          label: label || brand,
          brand,
          last4: cardDigits(number).slice(-4),
          expMonth,
          expYear,
          asksFirst: true,
          sites: [],
          createdAt: now,
          updatedAt: now,
          lastUsedAt: null,
        })
      }),
    updateCard: (cardId, input) =>
      respond(() => {
        const updated = { ...requireCard(cardId), ...input }
        world.cards = world.cards.map((card) =>
          card.id === cardId ? updated : card,
        )
        return updated
      }),
    deleteCard: (cardId) =>
      respond(() => {
        requireCard(cardId)
        world.cards = world.cards.filter(({ id }) => id !== cardId)
      }),
  }
}
