import { z } from "zod"

import { type Failure, unknownFailure } from "../../engine/failure"
import { CODEX_LABEL } from "./label"

/** A name such as "unauthorized", or an object with the name as its key. */
const errorInfoSchema = z.union([
  z.string(),
  z.record(
    z.string(),
    z.object({ httpStatusCode: z.number().nullish() }).nullish(),
  ),
])

export const turnErrorSchema = z.object({
  message: z.string(),
  codexErrorInfo: errorInfoSchema.nullish().catch(null),
})
export type TurnError = z.infer<typeof turnErrorSchema>

export const SIGN_IN: Failure = {
  reason:
    "The Codex CLI on this machine needs you to sign in again (run `codex login` there).",
  worthRetrying: false,
}
const OVERLOADED = "OpenAI is overloaded right now. Try again in a minute."
const SERVER_ERROR = "OpenAI had a server problem. Try again in a minute."
const TOO_FAST = "OpenAI wants us to slow down. Try again in a minute."

const REASONS: Record<string, string> = {
  unauthorized: SIGN_IN.reason,
  usageLimitExceeded:
    "The ChatGPT subscription has hit its usage limit for now. Try again later.",
  rateLimitExceeded: TOO_FAST,
  serverOverloaded: OVERLOADED,
  internalServerError: SERVER_ERROR,
  modelNotFound: "This account cannot use that model. Pick another one.",
}
const REASONS_BY_STATUS: Record<number, string> = {
  401: SIGN_IN.reason,
  429: TOO_FAST,
  500: SERVER_ERROR,
  502: SERVER_ERROR,
  503: OVERLOADED,
}

/** The backend's words for a model outside the subscription; it has no code. */
const NOT_YOUR_MODEL = /model is not supported when using Codex/i

function reasonFor({ message, codexErrorInfo: info }: TurnError) {
  if (NOT_YOUR_MODEL.test(message)) {
    return REASONS.modelNotFound
  }
  if (typeof info === "string") {
    return REASONS[info]
  }
  const status = Object.values(info ?? {})[0]?.httpStatusCode
  return status ? REASONS_BY_STATUS[status] : undefined
}

/** What Codex calls the error, and the status behind it if there was one. */
export function errorFacts({ codexErrorInfo: info }: TurnError) {
  if (typeof info === "string") {
    return { code: info }
  }
  const [code, about] = Object.entries(info ?? {})[0] ?? []
  return { code, httpStatus: about?.httpStatusCode ?? undefined }
}

/** Turns what the CLI reported into something a person can act on. */
export function explainFailure(error: TurnError): Failure {
  const known = reasonFor(error)
  const failure = known
    ? { reason: known, worthRetrying: false }
    : unknownFailure(CODEX_LABEL, error.message)
  return { ...failure, ...errorFacts(error), detail: error.message }
}
