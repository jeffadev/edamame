import { clip } from "../../lib/text"
import { frameLines } from "./stack-frames"

const MESSAGE_CHARS = 500
const STACK_CHARS = 4000
const STACK_LINES = 25
const NAME_PATTERN = /^[\w$]{1,60}$/
const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,60}$/
/** Drizzle lists the values of a failed query after the query itself. */
const QUERY_VALUES_PATTERN = /\nparams:[\s\S]*$/

export interface ErrorFacts {
  errorName: string | null
  message: string | null
  stack: string | null
  code?: string
}

/** A parser quotes what it could not read, which may be anybody's secret. */
function quotesContent(error: Error) {
  return error instanceof SyntaxError || error.name === "SyntaxError"
}

function messageOf(error: Error): string {
  if (quotesContent(error)) {
    return "Something could not be read as JSON or code"
  }
  const own = error.message.replace(QUERY_VALUES_PATTERN, "")
  return error.cause instanceof Error
    ? `${own} (${messageOf(error.cause)})`
    : own
}

function codeOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined
  }
  if ("code" in error && typeof error.code === "string") {
    return CODE_PATTERN.test(error.code) ? error.code : undefined
  }
  return "cause" in error ? codeOf(error.cause) : undefined
}

export function cleanName(name: string) {
  return NAME_PATTERN.test(name) ? name : "Error"
}

/** Leaves out the message, which the first lines of a stack repeat. */
export function cleanStack(stack: string, message: string) {
  const at = message === "" ? -1 : stack.indexOf(message)
  // Where there is no such header, the message could also be part of a name.
  const isHeader = at !== -1 && !stack.slice(0, at).includes("\n")
  const rest = isHeader ? stack.slice(at + message.length) : stack
  return clip(frameLines(rest, STACK_LINES), STACK_CHARS) || null
}

export function clipMessage(message: string) {
  return clip(message.trim(), MESSAGE_CHARS)
}

/** What was thrown, without the values that errors tend to repeat. */
export function describeError(error: unknown): ErrorFacts {
  if (!(error instanceof Error)) {
    const message = typeof error === "string" ? clipMessage(error) : null
    return { errorName: "NotAnError", message, stack: null }
  }
  const name = error.name === "Error" ? error.constructor.name : error.name
  const code = codeOf(error)
  return {
    errorName: cleanName(name),
    message: clipMessage(messageOf(error)),
    stack: cleanStack(error.stack ?? "", error.message),
    ...(code === undefined ? {} : { code }),
  }
}
