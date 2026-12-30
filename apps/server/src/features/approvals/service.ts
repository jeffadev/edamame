import type {
  AnswerApprovalInput,
  Approval,
  Purchase,
} from "@edamame/shared/approvals"

import { BadRequestError, ConflictError } from "../../lib/errors"
import type { CardsService } from "../cards/service"
import type { Engine } from "../engine/engine"
import type { SettingsService } from "../settings/service"
import type { ThreadService } from "../thread/service"

const ANSWERED = "This has been answered already"

export interface ApprovalsDeps {
  thread: ThreadService
  cards: CardsService
  engine: Engine
  settings: SettingsService
}

/** The user's answer to a pea that asked for a yes. */
export function createApprovals(deps: ApprovalsDeps) {
  const { thread, cards, engine, settings } = deps
  /** Messages being answered now, so that a double click counts once. */
  const answering = new Set<string>()

  async function allowPurchase(
    peaId: string,
    purchase: Purchase,
    { cardId, always = false }: AnswerApprovalInput,
  ): Promise<Purchase> {
    if (cardId === undefined) {
      throw new BadRequestError("Pick a card to pay with")
    }
    const { label } = await cards.allow(peaId, purchase.site, cardId, always)
    return { ...purchase, card: label, always }
  }

  function noteFor(approval: Approval, text: string, userName: string) {
    const isAllowed = approval.status === "allowed"
    if (approval.kind === "action") {
      return isAllowed
        ? `${userName} said yes to this: "${text}". Go ahead with exactly that.`
        : `${userName} said no to this: "${text}". Do not do it, and do not ask again unless they bring it up.`
    }
    const { site, amount, card } = approval
    return isAllowed
      ? `${userName} allowed paying ${amount} on ${site} with ${card ?? "the card"}. Look at the screen, click into each box and enter the card with card_type. Pay only if the total is still ${amount}, then check that the order went through.`
      : `${userName} chose not to pay ${amount} on ${site}. Do not buy it, and do not ask again unless they bring it up.`
  }

  return {
    async answer(messageId: string, input: AnswerApprovalInput) {
      if (answering.has(messageId)) {
        throw new ConflictError(ANSWERED)
      }
      answering.add(messageId)
      try {
        const row = await thread.requireRequest(messageId, "needs_approval")
        const { peaId, approval, text } = row
        if (approval?.status !== "waiting") {
          throw new ConflictError(ANSWERED)
        }
        const decided =
          input.allow && approval.kind === "purchase"
            ? await allowPurchase(peaId, approval, input)
            : approval
        const answered: Approval = {
          ...decided,
          status: input.allow ? "allowed" : "denied",
          answeredAt: Date.now(),
        }
        const item = await thread.setApproval(messageId, answered)
        const { userName } = await settings.get()
        engine.enqueueNote(peaId, noteFor(answered, text, userName))
        return item
      } finally {
        answering.delete(messageId)
      }
    },
  }
}

export type Approvals = ReturnType<typeof createApprovals>
