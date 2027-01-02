import { lookInputSchema } from "@edamame/shared/avatar-look"
import {
  createPeaInputSchema,
  updatePeaInputSchema,
} from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { peaParams } from "../../lib/params"
import { type AppEnv, keepOpen } from "../../lib/request-origin"
import { validate } from "../../lib/validate"

const PEA = API.pea(":peaId")

export function createPeasRoutes({ peas, roster }: AppDeps) {
  return new Hono<AppEnv>()
    .get(API.peas, async (c) => c.json(await roster.list()))
    .post(API.peas, validate("json", createPeaInputSchema), async (c) => {
      // Inventing somebody takes a few seconds.
      keepOpen(c)
      const input = c.req.valid("json")
      return c.json(await peas.create(input, { createdBy: "user" }), 201)
    })
    .get(PEA, validate("param", peaParams), async (c) =>
      c.json(await roster.get(c.req.valid("param").peaId)),
    )
    .patch(
      PEA,
      validate("param", peaParams),
      validate("json", updatePeaInputSchema),
      async (c) => {
        const { peaId } = c.req.valid("param")
        return c.json(await peas.update(peaId, c.req.valid("json")))
      },
    )
    .delete(PEA, validate("param", peaParams), async (c) => {
      await peas.remove(c.req.valid("param").peaId)
      return c.body(null, 204)
    })
    .post(API.peaRead(":peaId"), validate("param", peaParams), async (c) =>
      c.json(await peas.markRead(c.req.valid("param").peaId)),
    )
    .post(API.peaLook(":peaId"), validate("param", peaParams), async (c) =>
      c.json(await peas.refreshLook(c.req.valid("param").peaId)),
    )
    .put(
      API.peaLook(":peaId"),
      validate("param", peaParams),
      validate("json", lookInputSchema),
      async (c) => {
        const { peaId } = c.req.valid("param")
        return c.json(await peas.refreshLook(peaId, c.req.valid("json")))
      },
    )
    .post(API.peaStop(":peaId"), validate("param", peaParams), async (c) =>
      c.json(await peas.stop(c.req.valid("param").peaId)),
    )
}
