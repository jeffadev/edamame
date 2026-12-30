import type { Context } from "hono"
import { matchedRoutes } from "hono/route"

import type { ReportProblem } from "./problem"

/** Requests that carry what the user typed into a private form. */
const PRIVATE_ROUTE_PATTERN = /login|card|details|approval|auth/

/** The pattern, not the address: that has ids and secrets in it. */
function routeOf(c: Context) {
  const paths = matchedRoutes(c).map(({ path }) => path)
  return paths.findLast((path) => !path.endsWith("*")) ?? paths.at(-1) ?? "?"
}

/** Keeps the errors that a caller only sees as "Internal server error". */
export function requestFailures(report: ReportProblem) {
  return (error: Error, c: Context) => {
    // Whoever asked has gone, such as a turn that was stopped.
    if (error.name === "AbortError" || c.req.raw.signal.aborted) {
      return
    }
    const route = routeOf(c)
    report({
      kind: "request_failed",
      where: "http.request",
      error,
      hidesMessage: PRIVATE_ROUTE_PATTERN.test(route),
      context: { method: c.req.method, route },
    })
  }
}
