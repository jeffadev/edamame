import { isSharedCheckout } from "@edamame/shared/approvals"
import {
  type AddCardInput,
  cardBrand,
  cardDigits,
  isCardExpired,
  type SavedCard,
  type UpdateCardInput,
} from "@edamame/shared/cards"
import { z } from "zod"

import { AppError, BadRequestError, NotFoundError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import { oneLine } from "../../lib/text"
import type { CardEntry } from "../computer/login-field"
import type { Vault } from "../logins/vault"
import type { CardsRepository } from "./repository"

/** How long a yes lasts: enough for one checkout, with a detour. */
export const PURCHASE_MINUTES = 30

export type CardPart = CardEntry["part"]

const secretsSchema = z.object({
  number: z.string(),
  holder: z.string(),
  code: z.string(),
  postcode: z.string(),
})

interface Permit {
  site: string
  cardId: string
  until: number
}

export interface CardsDeps {
  repo: CardsRepository
  vault: Vault
  now?: () => number
}

function sealContext(id: string) {
  return `card:${id}`
}

/**
 * The payment cards, and which pea may use one where right now. A card is only
 * given out by `entryFor`, to the screen, for a pea with a permit for the site
 * in front of it: the user's yes to one purchase, or a standing one.
 */
export function createCardsService({ repo, vault, now = Date.now }: CardsDeps) {
  /** By pea. Not kept over a restart: then it asks again. */
  const permits = new Map<string, Permit>()

  async function require(id: string) {
    const row = await repo.find(id)
    if (!row) {
      throw new NotFoundError("Card")
    }
    return row
  }

  async function secretsOf(id: string, sealed: string) {
    try {
      const opened = await vault.open(sealed, sealContext(id))
      return secretsSchema.parse(JSON.parse(opened))
    } catch {
      // The cause is dropped on purpose: it could quote what was inside.
      throw new AppError(
        422,
        "CARD_UNREADABLE",
        "The saved card cannot be read any more. The user has to add it again.",
      )
    }
  }

  function permit(peaId: string, site: string, card: SavedCard) {
    if (isCardExpired(card, now())) {
      throw new BadRequestError(`${card.label} has expired`)
    }
    const until = now() + PURCHASE_MINUTES * 60_000
    permits.set(peaId, { site, cardId: card.id, until })
  }

  /** Takes back what is still open for a card. */
  function revoke(cardId: string) {
    for (const [peaId, open] of permits) {
      if (open.cardId === cardId) {
        permits.delete(peaId)
      }
    }
  }

  return {
    list(): Promise<SavedCard[]> {
      return repo.list()
    },

    async add(input: AddCardInput): Promise<SavedCard> {
      const { expMonth, expYear, holder, code, postcode } = input
      if (isCardExpired({ expMonth, expYear }, now())) {
        throw new BadRequestError("That card has expired")
      }
      const number = cardDigits(input.number)
      const id = newId()
      const brand = cardBrand(number)
      const secrets = {
        number,
        holder: oneLine(holder),
        code,
        postcode: oneLine(postcode),
      }
      return await repo.insert({
        id,
        label: oneLine(input.label) || brand,
        brand,
        last4: number.slice(-4),
        expMonth,
        expYear,
        asksFirst: true,
        sites: [],
        sealed: await vault.seal(JSON.stringify(secrets), sealContext(id)),
        createdAt: now(),
        updatedAt: now(),
        lastUsedAt: null,
      })
    },

    async update(id: string, input: UpdateCardInput): Promise<SavedCard> {
      const { sites } = await require(id)
      const { sites: keep, label, asksFirst } = input
      const card = await repo.update(id, {
        updatedAt: now(),
        ...(label === undefined ? {} : { label: oneLine(label) }),
        ...(asksFirst === undefined ? {} : { asksFirst }),
        ...(keep ? { sites: sites.filter((site) => keep.includes(site)) } : {}),
      })
      if (!card) {
        throw new NotFoundError("Card")
      }
      if (keep || asksFirst) {
        revoke(id)
      }
      return card
    },

    async remove(id: string) {
      if (!(await repo.remove(id))) {
        throw new NotFoundError("Card")
      }
      revoke(id)
    },

    /** The user said yes to this purchase. */
    async allow(peaId: string, site: string, cardId: string, always: boolean) {
      const { sealed: _, ...card } = await require(cardId)
      permit(peaId, site, card)
      if (always && !isSharedCheckout(site) && !card.sites.includes(site)) {
        await repo.update(cardId, { sites: [...card.sites, site] })
      }
      return card
    },

    /** Goes ahead without asking, if the user has said that is fine here. */
    async allowStanding(peaId: string, site: string) {
      const usable = (await repo.list()).filter(
        (card) => !isCardExpired(card, now()),
      )
      const card =
        usable.find(({ sites }) => sites.includes(site)) ??
        usable.find(({ asksFirst }) => !asksFirst)
      if (card) {
        permit(peaId, site, card)
      }
      return card
    },

    /** One part of the card this pea may use on this site. */
    async entryFor(
      peaId: string,
      site: string,
      part: CardPart,
    ): Promise<CardEntry> {
      const open = permits.get(peaId)
      if (open?.site !== site || open.until <= now()) {
        throw new AppError(
          403,
          "NOT_ALLOWED",
          `Paying on ${site} is not allowed right now. Ask with ask_to_pay first.`,
        )
      }
      const card = await require(open.cardId)
      const { expMonth: month, expYear: year } = card
      if (part === "expiry" || part === "month" || part === "year") {
        return { site, part, month, year }
      }
      const secrets = await secretsOf(card.id, card.sealed)
      const text = part === "name" ? secrets.holder : secrets[part]
      if (!text) {
        throw new BadRequestError("There is no postcode saved with this card")
      }
      if (part === "number") {
        await repo.update(card.id, { lastUsedAt: now() })
      }
      return { site, part, text }
    },
  }
}

export type CardsService = ReturnType<typeof createCardsService>
