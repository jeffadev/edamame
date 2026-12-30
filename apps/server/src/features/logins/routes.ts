import { fillLoginInputSchema } from "@edamame/shared/logins"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { loginParams, messageParams } from "../../lib/params"
import { validate } from "../../lib/validate"

export function createLoginsRoutes({ logins, loginRequests }: AppDeps) {
  return new Hono()
    .post(
      API.loginFill(":messageId"),
      validate("param", messageParams),
      validate("json", fillLoginInputSchema),
      async (c) => {
        const { messageId } = c.req.valid("param")
        return c.json(await loginRequests.fill(messageId, c.req.valid("json")))
      },
    )
    .post(
      API.loginDecline(":messageId"),
      validate("param", messageParams),
      async (c) =>
        c.json(await loginRequests.decline(c.req.valid("param").messageId)),
    )
    .get(API.logins, async (c) => c.json(await logins.list()))
    .delete(
      API.savedLogin(":loginId"),
      validate("param", loginParams),
      async (c) => {
        await logins.remove(c.req.valid("param").loginId)
        return c.body(null, 204)
      },
    )
}
