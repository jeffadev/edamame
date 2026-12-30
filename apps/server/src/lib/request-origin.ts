import type { Context } from "hono"

import type { ScreenSocketData } from "../features/computer/screen-socket"

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"])
/** Set by the HTTPS front (tailscale serve), never by our own CLI child. */
const FRONT_PROXY_HEADERS = [
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "forwarded",
  "tailscale-user-login",
]

/** The parts of Bun's server that handlers use, passed as Hono bindings. */
export interface ServerBindings {
  requestIP(request: Request): { address: string } | null
  timeout(request: Request, seconds: number): void
  upgrade(
    request: Request,
    options: { data: ScreenSocketData; headers: Record<string, string> },
  ): boolean
}

export interface AppEnv {
  // Missing when a test calls the app without a server.
  Bindings: Partial<ServerBindings> | undefined
}

/**
 * Whether a request came straight from a process on this machine. Behind the
 * front proxy every request has a loopback address, so that alone proves
 * nothing: anything carrying the front proxy's headers is remote.
 */
export function isDirectLocalRequest(c: Context<AppEnv>) {
  const address = c.env?.requestIP?.(c.req.raw)?.address
  return (
    address !== undefined &&
    LOOPBACK_ADDRESSES.has(address) &&
    FRONT_PROXY_HEADERS.every((name) => c.req.header(name) === undefined)
  )
}

function isLoopbackHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
}

/**
 * Whether a WebSocket comes from our own page. Browsers let any site open
 * one, and send the cookie along when the site is on this same host. Without
 * an Origin it is not a browser. The web dev server is another port of this
 * machine.
 */
export function isOwnPage(c: Context<AppEnv>) {
  const origin = c.req.header("origin")
  if (origin === undefined) {
    return true
  }
  if (!URL.canParse(origin)) {
    return false
  }
  const { host } = new URL(origin)
  const ours = [c.req.header("host"), c.req.header("x-forwarded-host")]
  return ours.some(
    (name) =>
      name !== undefined &&
      (name === host || (isLoopbackHost(name) && isLoopbackHost(host))),
  )
}

export function isHttps(c: Context<AppEnv>) {
  return c.req.header("x-forwarded-proto")?.split(",")[0]?.trim() === "https"
}

/** Streams may sit idle longer than Bun's default timeout allows. */
export function keepOpen(c: Context<AppEnv>) {
  c.env?.timeout?.(c.req.raw, 0)
}
