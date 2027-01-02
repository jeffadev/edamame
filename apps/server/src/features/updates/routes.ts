import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { ForbiddenError } from "../../lib/errors"
import { type AppEnv, isOwnPage } from "../../lib/request-origin"

export function createUpdateRoutes({ updates }: AppDeps) {
  return new Hono<AppEnv>()
    .get(API.update, (c) => c.json(updates.status()))
    .post(API.updateCheck, async (c) => c.json(await updates.check()))
    .post(API.updateInstall, (c) => {
      // It changes what runs on this machine: only our own page may ask.
      if (!isOwnPage(c)) {
        throw new ForbiddenError("Not from this page")
      }
      return c.json(updates.install(), 202)
    })
}
