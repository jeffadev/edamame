import type { LoginField } from "@edamame/shared/logins"
import { z } from "zod"

import { AppError } from "../../lib/errors"
import { COMPUTER_CONTAINER } from "./container"
import { type RunResult, runRuntime, type RuntimeName } from "./runtime"

const WHERE_TIMEOUT_MS = 20_000
const TYPE_TIMEOUT_MS = 150_000

export interface LoginEntry {
  site: string
  kind: LoginField["kind"]
  text: string
}

/** One part of a payment card. The box decides how a date is written. */
export type CardEntry = { site: string } & (
  | { part: "number" | "name" | "code" | "postcode"; text: string }
  | { part: "expiry" | "month" | "year"; month: number; year: number }
)

const refusedSchema = z.object({ ok: z.literal(false), reason: z.string() })
const whereSchema = z.object({
  ok: z.literal(true),
  site: z.string().min(1),
  field: z.enum(["password", "text", "none", "frame"]),
})
const typedSchema = z.object({ ok: z.literal(true) })
const saysSchema = z.object({ ok: z.literal(true), says: z.boolean() })

export type FocusedPage = Pick<z.infer<typeof whereSchema>, "site" | "field">

class LoginFieldError extends AppError {
  constructor(reason: string) {
    super(422, "LOGIN_FIELD", reason)
  }
}

/**
 * Reads the script's one line of JSON. A refusal says why, in words meant for
 * the pea. Anything else it printed is dropped: a crash could quote the value.
 */
export function readLoginFieldAnswer<Answer>(
  result: Pick<RunResult, "ok" | "stdout">,
  schema: z.ZodType<Answer>,
): Answer {
  let answer: unknown
  try {
    answer = result.ok
      ? JSON.parse(new TextDecoder().decode(result.stdout))
      : null
  } catch {
    answer = null
  }
  const refused = refusedSchema.safeParse(answer)
  if (refused.success) {
    throw new LoginFieldError(refused.data.reason)
  }
  const parsed = schema.safeParse(answer)
  if (!parsed.success) {
    throw new LoginFieldError(
      "That did not work. Look at the screen before you try again.",
    )
  }
  return parsed.data
}

/** The request is about the page this pea is on. It goes in on stdin only: arguments show up in process lists. */
export function runLoginField(
  runtime: RuntimeName,
  peaId: string,
  request: object,
  timeoutMs: number,
) {
  return runRuntime(
    runtime,
    ["exec", "-i", "--user", "pea", COMPUTER_CONTAINER, "login-field"],
    { stdin: JSON.stringify({ ...request, pea: peaId }), timeoutMs },
  )
}

/** Which site and kind of box has the keyboard. */
export async function readFocusedPage(
  runtime: RuntimeName,
  peaId: string,
): Promise<FocusedPage> {
  const request = { do: "where" }
  const result = await runLoginField(runtime, peaId, request, WHERE_TIMEOUT_MS)
  return readLoginFieldAnswer(result, whereSchema)
}

/** Types a value, if the page and the box are the ones it belongs in. */
export async function typeLoginField(
  runtime: RuntimeName,
  peaId: string,
  { site, kind, text }: LoginEntry,
) {
  const request = { do: "type", site, kind, text }
  readLoginFieldAnswer(
    await runLoginField(runtime, peaId, request, TYPE_TIMEOUT_MS),
    typedSchema,
  )
}

/** Types part of a card, also into a payment company's frame in that page. */
export async function typeCardField(
  runtime: RuntimeName,
  peaId: string,
  entry: CardEntry,
) {
  const request = { do: "card", ...entry }
  readLoginFieldAnswer(
    await runLoginField(runtime, peaId, request, TYPE_TIMEOUT_MS),
    typedSchema,
  )
}

/** Whether the pea's page, if of this site, has the text on it. */
export async function readPageSays(
  runtime: RuntimeName,
  peaId: string,
  site: string,
  text: string,
) {
  const result = await runLoginField(
    runtime,
    peaId,
    { do: "says", site, text },
    WHERE_TIMEOUT_MS,
  )
  return readLoginFieldAnswer(result, saysSchema).says
}
