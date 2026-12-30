import { API } from "@edamame/shared/routes"
import { type AuthState, loginInputSchema } from "@edamame/shared/settings"
import { type Context, Hono } from "hono"
import { deleteCookie, getCookie, setCookie } from "hono/cookie"
import { defineMiddleware } from "hono/handler"

import type { AppDeps } from "../../deps"
import { UnauthorizedError } from "../../lib/errors"
import { type AppEnv, isHttps } from "../../lib/request-origin"
import { validate } from "../../lib/validate"
import { SESSION_SECONDS } from "./service"

const COOKIE = "edamame_session"

type AuthDeps = Pick<AppDeps, "auth">

/** Every route mounted after this needs the session cookie. */
export function createAuthGuard({ auth }: AuthDeps) {
  return defineMiddleware<AppEnv>(async (c, next) => {
    if (!(await auth.isSignedIn(getCookie(c, COOKIE)))) {
      throw new UnauthorizedError()
    }
    await next()
  })
}

export function createAuthRoutes({ auth }: AuthDeps) {
  function cookieOptions(c: Context<AppEnv>) {
    return {
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      // Also has to work at http://127.0.0.1, where Secure would drop it.
      secure: isHttps(c),
    } as const
  }

  function state(authenticated: boolean): AuthState {
    return { required: auth.enabled, authenticated }
  }

  return new Hono<AppEnv>()
    .get(API.authState, async (c) =>
      c.json(state(await auth.isSignedIn(getCookie(c, COOKIE)))),
    )
    .post(API.login, validate("json", loginInputSchema), async (c) => {
      const token = await auth.login(c.req.valid("json").passcode)
      setCookie(c, COOKIE, token, {
        ...cookieOptions(c),
        maxAge: SESSION_SECONDS,
      })
      return c.json(state(true))
    })
    .post(API.logout, async (c) => {
      const token = getCookie(c, COOKIE)
      if (token !== undefined) {
        await auth.logout(token)
      }
      deleteCookie(c, COOKIE, cookieOptions(c))
      return c.json(state(!auth.enabled))
    })
}
