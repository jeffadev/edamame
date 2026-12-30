import { API } from "@edamame/shared/routes"
import {
  sendMessageInputSchema,
  setReactionInputSchema,
  THREAD_PAGE_DEFAULT,
  THREAD_PAGE_MAX,
} from "@edamame/shared/thread"
import { Hono } from "hono"
import { z } from "zod"

import type { AppDeps } from "../../deps"
import { messageParams, peaParams } from "../../lib/params"
import { validate } from "../../lib/validate"

const pageQuery = z.object({
  before: z.coerce.number().int().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(THREAD_PAGE_MAX)
    .default(THREAD_PAGE_DEFAULT),
})
const searchQuery = z.object({
  q: z.string().max(200),
  peaId: z.string().optional(),
})

export function createThreadRoutes({
  thread,
  sendMessage,
  finishHelp,
}: AppDeps) {
  return new Hono()
    .get(
      API.thread(":peaId"),
      validate("param", peaParams),
      validate("query", pageQuery),
      async (c) => {
        const { before, limit } = c.req.valid("query")
        const { peaId } = c.req.valid("param")
        return c.json(await thread.page(peaId, before, limit))
      },
    )
    .post(
      API.messages(":peaId"),
      validate("param", peaParams),
      validate("json", sendMessageInputSchema),
      async (c) => {
        const { peaId } = c.req.valid("param")
        return c.json(await sendMessage(peaId, c.req.valid("json")), 201)
      },
    )
    .put(
      API.reaction(":messageId"),
      validate("param", messageParams),
      validate("json", setReactionInputSchema),
      async (c) => {
        const { messageId } = c.req.valid("param")
        const { emoji } = c.req.valid("json")
        return c.json(await thread.react(messageId, "user", emoji))
      },
    )
    .post(
      API.helpDone(":messageId"),
      validate("param", messageParams),
      async (c) => c.json(await finishHelp(c.req.valid("param").messageId)),
    )
    .get(API.search, validate("query", searchQuery), async (c) => {
      const { q, peaId } = c.req.valid("query")
      return c.json(await thread.search(q, peaId))
    })
}
