import { detailsInputSchema } from "@edamame/shared/details"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { detailsParams } from "../../lib/params"
import { validate } from "../../lib/validate"

export function createDetailsRoutes({ details }: AppDeps) {
  return new Hono()
    .get(API.details, async (c) => c.json(await details.list()))
    .post(API.details, validate("json", detailsInputSchema), async (c) =>
      c.json(await details.add(c.req.valid("json")), 201),
    )
    .put(
      API.detailsItem(":detailsId"),
      validate("param", detailsParams),
      validate("json", detailsInputSchema),
      async (c) => {
        const { detailsId } = c.req.valid("param")
        return c.json(await details.update(detailsId, c.req.valid("json")))
      },
    )
    .delete(
      API.detailsItem(":detailsId"),
      validate("param", detailsParams),
      async (c) => {
        await details.remove(c.req.valid("param").detailsId)
        return c.body(null, 204)
      },
    )
}
