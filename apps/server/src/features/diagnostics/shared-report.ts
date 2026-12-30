import { CLI_IDS, PEA_MODELS } from "@edamame/shared/models"
import { PROBLEM_KINDS } from "@edamame/shared/problems"

import { TURN_EVENT_TYPES } from "../engine/cli"
import { DESCRIPTIONS } from "../engine/tool-descriptions"
import { cleanName } from "./describe-error"
import { PLACES, type ProblemContext } from "./problem"
import { scrub } from "./scrub"
import { publicFrames, type StackFrame } from "./stack-frames"
import type { ProblemRow } from "./table"

const OTHER = "other"
const MAX_TOOLS = 10
const TURN_KINDS = ["chat", "routine", "pea"]
/** One word, as CLIs name their errors. No room for a sentence or an address. */
const CODE_PATTERN = /^[a-z][a-z0-9_]{0,59}$/i
const VERSION_PATTERN = /^\d+(?:\.\d+){1,3}(?:-[a-z]+(?:\.\d+)?)?$/i
const MODEL_IDS: string[] = PEA_MODELS.map(({ id }) => id)
/** Our own tools, and the ones of a CLI that peas may use. */
const TOOL_NAMES = Object.keys(DESCRIPTIONS)

/** The machine as far as it matters to a bug. */
export interface Machine {
  edamame: string
  bun: string
  platform: string
  arch: string
  /** Where the code is, to take it off the paths in a stack. */
  root: string
}

type Fact = string | number | boolean | string[]

export interface SharedReport {
  kind: string
  where: string
  source: string
  level: string
  errorName: string | null
  /** Null unless it is our own words. */
  message: string | null
  count: number
  context: Record<string, Fact>
  frames: StackFrame[]
  edamame: string
  bun: string
  platform: string
  arch: string
}

function oneOf(known: readonly string[]) {
  return (value: unknown) =>
    typeof value === "string" && known.includes(value) ? value : OTHER
}

function matching(pattern: RegExp) {
  return (value: unknown) =>
    typeof value === "string" && pattern.test(value) ? value : OTHER
}

function count(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : undefined
}

function yesOrNo(value: unknown) {
  return typeof value === "boolean" ? value : undefined
}

function toolNames(value: unknown) {
  return Array.isArray(value)
    ? value.slice(0, MAX_TOOLS).map(oneOf(TOOL_NAMES))
    : undefined
}

/** What may be shared of the context, and what each fact must look like. */
const FACTS: Partial<
  Record<keyof ProblemContext, (value: unknown) => Fact | undefined>
> = {
  cli: oneOf(CLI_IDS),
  cliVersion: matching(VERSION_PATTERN),
  model: oneOf(MODEL_IDS),
  turnKind: oneOf(TURN_KINDS),
  tool: oneOf(TOOL_NAMES),
  runningTools: toolNames,
  code: matching(CODE_PATTERN),
  endReason: matching(CODE_PATTERN),
  stopReason: matching(CODE_PATTERN),
  retryCode: matching(CODE_PATTERN),
  lastEvent: oneOf(TURN_EVENT_TYPES),
  httpStatus: count,
  retries: count,
  exitCode: count,
  events: count,
  steps: count,
  durationMs: count,
  quietMs: count,
  toolMs: count,
  live: yesOrNo,
  hadOutput: yesOrNo,
  retryWorked: yesOrNo,
}

function sharedContext(context: ProblemContext) {
  const facts: Record<string, Fact> = {}
  for (const [key, read] of Object.entries(FACTS)) {
    const value: unknown = context[key as keyof ProblemContext]
    const fact = value === undefined ? undefined : read(value)
    if (fact !== undefined) {
      facts[key] = fact
    }
  }
  return facts
}

/**
 * Everything that may ever leave this machine about a problem. Built from a
 * list of what is allowed: whatever this function does not name stays here.
 */
export function toSharedReport(
  problem: ProblemRow,
  { edamame, bun, platform, arch, root }: Machine,
): SharedReport {
  const { errorName, message, stack } = problem
  return {
    kind: oneOf(PROBLEM_KINDS)(problem.kind),
    where: oneOf(PLACES)(problem.where),
    source: oneOf(["server", "web"])(problem.source),
    level: oneOf(["error", "warning"])(problem.level),
    errorName: errorName === null ? null : cleanName(errorName),
    message: problem.messageIsOurs && message !== null ? scrub(message) : null,
    count: problem.count,
    context: sharedContext(problem.context),
    frames: stack === null ? [] : publicFrames(stack, root),
    edamame,
    bun,
    platform,
    arch,
  }
}
