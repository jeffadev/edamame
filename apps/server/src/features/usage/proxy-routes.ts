import { type Context, Hono } from "hono"

import type { AppDeps } from "../../deps"
import { NotFoundError } from "../../lib/errors"
import {
  type AppEnv,
  isDirectLocalRequest,
  keepOpen,
} from "../../lib/request-origin"
import { secureEquals } from "../../lib/secure-compare"
import { PROXY_PREFIX } from "./proxy"

const BASE = `${PROXY_PREFIX}/:secret/:peaId/:turnId`

/** Everything wrong looks like a missing route, to give nothing away. */
export function createProxyRoutes({ proxy }: Pick<AppDeps, "proxy">) {
  function handle(c: Context<AppEnv, `${typeof BASE}/*`>) {
    const { secret, peaId, turnId } = c.req.param()
    if (!secureEquals(secret, proxy.secret) || !isDirectLocalRequest(c)) {
      throw new NotFoundError("Route")
    }
    const turn = proxy.find(peaId, turnId)
    if (!turn) {
      throw new NotFoundError("Route")
    }
    keepOpen(c)
    const { pathname, search } = new URL(c.req.url)
    const base = `${PROXY_PREFIX}/${secret}/${peaId}/${turnId}`
    return proxy.forward(turn, c.req.raw, pathname.slice(base.length) + search)
  }
  return new Hono<AppEnv>().all(`${BASE}/*`, handle)
}
