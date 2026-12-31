import { API } from "@edamame/shared/routes"
import { Hono } from "hono"
import { z } from "zod"

import type { AppDeps } from "../../deps"
import { AppError } from "../../lib/errors"
import { type AppEnv, isOwnPage } from "../../lib/request-origin"
import { validate } from "../../lib/validate"

const SUBPROTOCOL = "binary"

const commandsQuery = z.object({
  peaId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
})

/** Whose window to put in front. */
const screenQuery = z.object({ pea: z.string().max(100).optional() })

export function createComputerRoutes({ computer }: AppDeps) {
  return new Hono<AppEnv>()
    .get(API.computer, (c) => c.json(computer.status()))
    .get(API.computerCommands, validate("query", commandsQuery), async (c) => {
      const { peaId, limit } = c.req.valid("query")
      return c.json(await computer.listCommands(peaId, limit))
    })
    .post(API.computerRestart, (c) => c.json(computer.restart()))
    .get(API.computerScreenshot, async (c) => {
      const png = await computer.screenshot()
      return c.body(new Uint8Array(png), 200, {
        "content-type": "image/png",
        "cache-control": "no-store",
      })
    })
    .get(API.computerScreen, validate("query", screenQuery), (c) => {
      if (!isOwnPage(c)) {
        throw new AppError(403, "FORBIDDEN", "Not from this page")
      }
      computer.requireScreen()
      const offered = c.req.header("sec-websocket-protocol")?.split(/,\s*/)
      const upgraded = c.env?.upgrade?.(c.req.raw, {
        data: {
          stream: null,
          resume: null,
          peaId: c.req.valid("query").pea ?? null,
        },
        headers: offered?.includes(SUBPROTOCOL)
          ? { "sec-websocket-protocol": SUBPROTOCOL }
          : {},
      })
      if (!upgraded) {
        throw new AppError(426, "UPGRADE_REQUIRED", "This is a WebSocket")
      }
      // Bun has answered already and ignores this.
      return c.body(null)
    })
}
