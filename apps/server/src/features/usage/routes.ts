import { API } from "@edamame/shared/routes"
import { usagePeriodSchema } from "@edamame/shared/usage"
import { Hono } from "hono"
import { z } from "zod"

import type { AppDeps } from "../../deps"
import { validate } from "../../lib/validate"

const usageQuery = z.object({
  period: usagePeriodSchema.default("7d"),
  peaId: z.string().optional(),
})

export function createUsageRoutes({ usage }: AppDeps) {
  return new Hono().get(API.usage, validate("query", usageQuery), async (c) => {
    const { period, peaId } = c.req.valid("query")
    return c.json(await usage.summary(period, peaId ?? null))
  })
}
