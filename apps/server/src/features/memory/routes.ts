import {
  createMemoryInputSchema,
  updateMemoryInputSchema,
} from "@edamame/shared/memories"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { memoryParams, peaParams } from "../../lib/params"
import { validate } from "../../lib/validate"

const MEMORY = API.memoryItem(":memoryId")

export function createMemoryRoutes({ memory }: AppDeps) {
  return new Hono()
    .get(API.memory(":peaId"), validate("param", peaParams), async (c) =>
      c.json(await memory.overview(c.req.valid("param").peaId)),
    )
    .post(
      API.memories(":peaId"),
      validate("param", peaParams),
      validate("json", createMemoryInputSchema),
      async (c) => {
        const { peaId } = c.req.valid("param")
        const input = c.req.valid("json")
        return c.json(await memory.create(peaId, input, "user"), 201)
      },
    )
    .patch(
      MEMORY,
      validate("param", memoryParams),
      validate("json", updateMemoryInputSchema),
      async (c) => {
        const { memoryId } = c.req.valid("param")
        return c.json(await memory.update(memoryId, c.req.valid("json")))
      },
    )
    .delete(MEMORY, validate("param", memoryParams), async (c) => {
      await memory.remove(c.req.valid("param").memoryId)
      return c.body(null, 204)
    })
}
