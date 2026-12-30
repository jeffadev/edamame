import { PEA_MODELS } from "@edamame/shared/models"
import { API } from "@edamame/shared/routes"
import {
  type Bootstrap,
  updateSettingsInputSchema,
} from "@edamame/shared/settings"
import { Hono } from "hono"

import packageJson from "../../../package.json"
import type { AppDeps } from "../../deps"
import { validate } from "../../lib/validate"

export function createSettingsRoutes(deps: AppDeps) {
  const { settings, roster, computer, clis, updates } = deps
  return new Hono()
    .get(API.settings, async (c) => c.json(await settings.get()))
    .patch(
      API.settings,
      validate("json", updateSettingsInputSchema),
      async (c) => c.json(await settings.update(c.req.valid("json"))),
    )
    .get(API.bootstrap, async (c) => {
      const bootstrap: Bootstrap = {
        settings: await settings.get(),
        peas: await roster.list(),
        computer: computer.status(),
        models: [...PEA_MODELS],
        clis: await clis.health(),
        // Pages from before `clis` stay open and refuse a bootstrap without it.
        claude: await clis.get("claude").health(),
        serverVersion: packageJson.version,
        update: updates.status(),
      }
      return c.json(bootstrap)
    })
}
