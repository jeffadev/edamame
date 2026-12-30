import { webProblemInputSchema } from "@edamame/shared/problems"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"

import type { AppDeps } from "../../deps"
import { AppError } from "../../lib/errors"
import { createRateLimit } from "../../lib/rate-limit"
import { validate } from "../../lib/validate"

const MAX_BODY_BYTES = 64 * 1024
const MAX_REPORTS = 20
const REPORTS_WINDOW_MS = 60_000

export function createDiagnosticsRoutes({
  diagnostics,
}: Pick<AppDeps, "diagnostics">) {
  const mayReport = createRateLimit(MAX_REPORTS, REPORTS_WINDOW_MS)
  return new Hono()
    .get(API.problems, async (c) => c.json(await diagnostics.list()))
    .delete(API.problems, async (c) => {
      await diagnostics.clear()
      return c.body(null, 204)
    })
    .post(
      API.problems,
      async (_, next) => {
        if (!mayReport()) {
          throw new AppError(429, "TOO_MANY_REQUESTS", "That is enough for now")
        }
        await next()
      },
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: () => {
          throw new AppError(
            413,
            "PAYLOAD_TOO_LARGE",
            "That report is too long",
          )
        },
      }),
      validate("json", webProblemInputSchema),
      (c) => {
        diagnostics.reportFromWeb(c.req.valid("json"))
        return c.body(null, 204)
      },
    )
}
