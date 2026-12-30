import type { WebPlace } from "@edamame/shared/problems"

import { ApiError } from "@/lib/api/api-error"
import { api } from "@/lib/api/client"

const NAME_CHARS = 60
const MESSAGE_CHARS = 1000
const STACK_CHARS = 8000
/** An error in a loop says nothing new after this many. */
const MAX_REPORTS = 10
/**
 * How browsers put it when a request, or a file of an older build, does not
 * arrive. That is the network, not a bug.
 */
const NETWORK_PATTERN =
  /failed to fetch|load failed|networkerror|importing a module script failed|error loading dynamically imported module/i

/** One error can surface twice, such as in a screen and in the window. */
const seen = new WeakSet()
let reports = 0

function isOrdinary(error: Error) {
  return (
    error instanceof ApiError ||
    error.name === "AbortError" ||
    NETWORK_PATTERN.test(error.message)
  )
}

/**
 * Tells the server that something broke here, so it is kept with the other
 * problems. The server is the only one that ever hears of it from this page.
 */
export function reportProblem(where: WebPlace, error: unknown) {
  // Anything else that was thrown could be content, and has no stack.
  if (!(error instanceof Error) || isOrdinary(error) || seen.has(error)) {
    return
  }
  seen.add(error)
  if (reports >= MAX_REPORTS) {
    return
  }
  reports += 1
  const { name, message, stack } = error
  api()
    .reportProblem({
      where,
      name: name.slice(0, NAME_CHARS),
      message: message.slice(0, MESSAGE_CHARS),
      stack: stack?.slice(0, STACK_CHARS) ?? null,
    })
    .catch(() => {
      // Signed out or offline. That it was not told is no new problem.
    })
}

/** Catches what nobody else did. */
export function watchForProblems() {
  window.addEventListener("error", ({ error }) => {
    reportProblem("web.error", error)
  })
  window.addEventListener("unhandledrejection", ({ reason }) => {
    reportProblem("web.rejection", reason)
  })
}
