import { Hono } from "hono"

import type { AppDeps } from "../../../deps"
import { NotFoundError } from "../../../lib/errors"
import {
  type AppEnv,
  isDirectLocalRequest,
  keepOpen,
} from "../../../lib/request-origin"
import { GATEWAY_PREFIX, KEY_HEADER } from "./gateway"

/** Everything wrong looks like a missing route, to give nothing away. */
export function createCodexGatewayRoutes({
  codexGateway,
}: Pick<AppDeps, "codexGateway">) {
  return new Hono<AppEnv>().all(`${GATEWAY_PREFIX}/*`, (c) => {
    const turn = codexGateway.find(c.req.header(KEY_HEADER) ?? "")
    const path = new URL(c.req.url).pathname.slice(GATEWAY_PREFIX.length)
    if (
      !turn ||
      !isDirectLocalRequest(c) ||
      !codexGateway.serves(c.req.method, path)
    ) {
      throw new NotFoundError("Route")
    }
    keepOpen(c)
    return codexGateway.forward(turn, c.req.raw, path)
  })
}
