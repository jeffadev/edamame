import {
  addCardInputSchema,
  updateCardInputSchema,
} from "@edamame/shared/cards"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { cardParams } from "../../lib/params"
import { validate } from "../../lib/validate"

export function createCardsRoutes({ cards }: AppDeps) {
  return new Hono()
    .get(API.cards, async (c) => c.json(await cards.list()))
    .post(API.cards, validate("json", addCardInputSchema), async (c) =>
      c.json(await cards.add(c.req.valid("json")), 201),
    )
    .patch(
      API.card(":cardId"),
      validate("param", cardParams),
      validate("json", updateCardInputSchema),
      async (c) => {
        const { cardId } = c.req.valid("param")
        return c.json(await cards.update(cardId, c.req.valid("json")))
      },
    )
    .delete(API.card(":cardId"), validate("param", cardParams), async (c) => {
      await cards.remove(c.req.valid("param").cardId)
      return c.body(null, 204)
    })
}
