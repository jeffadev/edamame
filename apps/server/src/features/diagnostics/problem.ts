import type { CliId } from "@edamame/shared/models"
import {
  type Problem,
  type ProblemKind,
  WEB_PLACES,
} from "@edamame/shared/problems"

/** The spots that report problems. Fixed labels, so they say nothing private. */
export const PLACES = [
  "engine.turn",
  "engine.run",
  "engine.finish",
  "engine.start",
  "engine.restart",
  "engine.hand_over",
  "engine.rollover",
  "engine.digest",
  "tools.run",
  "tools.finds",
  "usage.record",
  "peas.naming",
  "peas.forget",
  "routines.scheduler",
  "computer.measure",
  "computer.start",
  "computer.restart",
  "startup.clis",
  "startup.prompts",
  "startup.resume",
  "startup.first_pea",
  "updates.install",
  "http.request",
  "process.exception",
  "process.rejection",
  ...WEB_PLACES,
] as const
export type Place = (typeof PLACES)[number]

/**
 * Facts about the moment it went wrong. Never content: no tool input or
 * output, no prompt, no text of a message, no name anybody chose. What may be
 * shared of it is decided in `shared-report.ts`.
 */
export interface ProblemContext {
  cli?: CliId
  cliVersion?: string
  model?: string
  turnKind?: "chat" | "routine" | "pea"
  /** The tool it is about. */
  tool?: string
  /** Tools that were still running. */
  runningTools?: string[]
  /** The CLI's own name for what went wrong. */
  code?: string
  /** Why the CLI says it stopped, in its words for that. */
  endReason?: string
  stopReason?: string
  httpStatus?: number
  /** Failed requests to the model that the CLI tried again. */
  retries?: number
  retryCode?: string
  exitCode?: number
  lastEvent?: string
  events?: number
  steps?: number
  durationMs?: number
  /** How long nothing had happened. */
  quietMs?: number
  toolMs?: number
  /** On a session that was carried on, not a fresh one. */
  live?: boolean
  hadOutput?: boolean
  retryWorked?: boolean
  /** Only on this machine: the code of a system or database error. */
  errorCode?: string
  /** Only on this machine: the request that failed, as a pattern. */
  method?: string
  route?: string
}

export interface ProblemInput {
  kind: ProblemKind
  where: Place
  /** Left out, it is a warning for an `AppError` and an error otherwise. */
  level?: Problem["level"]
  /** Gives the name, the message and the stack. */
  error?: unknown
  /** The error's own message could quote what the user keeps private. */
  hidesMessage?: boolean
  /** Our own fixed words. The only kind of message that is ever shared. */
  ownMessage?: string
  /** Words from elsewhere, when there is no error object. Never shared. */
  detail?: string
  stderr?: string | undefined
  context?: ProblemContext
  peaId?: string
  turnId?: string
}

/** Returns at once and never throws: a problem must not cause another one. */
export type ReportProblem = (problem: ProblemInput) => void
