import { PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

import type {
  ProblemContext,
  ProblemInput,
  ReportProblem,
} from "../diagnostics/problem"
import type { CliFacts, TurnEvent } from "./cli"
import type { Failure } from "./failure"

/** Thinking and writing a long file are silent, but not for this long. */
export const QUIET_MS = 5 * 60_000
/** More than the longest command may take, with the wait for the computer. */
export const SLOW_TOOL_MS = 15 * 60_000
const CHECK_EVERY_MS = 30_000
/** Waits for another pea on purpose, up to a limit of its own. */
const PATIENT_TOOLS = new Set<string>([PEA_MESSAGE_TOOL])

export interface TurnWatchDeps {
  report: ReportProblem
  /** Which turn this is, and on what it runs. */
  peaId: string
  turnId: string
  context: ProblemContext
  now?: () => number
}

export interface TurnEnding {
  /** By the user or a restart. What it left open then is no problem. */
  wasStopped: boolean
  hasTimedOut: boolean
  /** What the CLI's stream threw, if it did. */
  error?: unknown
}

/**
 * Looks on while a turn runs and reports what goes wrong with it. It changes
 * nothing about the turn.
 */
export function createTurnWatch(deps: TurnWatchDeps) {
  const { report, peaId, turnId, now = Date.now } = deps
  const startedAt = now()
  const running = new Map<string, { name: string; since: number }>()
  const reported = new Set<ProblemInput["kind"]>()
  let events = 0
  let lastEvent: TurnEvent["type"] | null = null
  let lastEventAt = startedAt
  let hadOutput = false
  let failure: Failure | null = null
  let finished = false
  let facts: CliFacts = {}

  function context(more: ProblemContext = {}): ProblemContext {
    const { stderr: _, wasCutShort: __, ...told } = facts
    return {
      ...deps.context,
      ...told,
      events,
      ...(lastEvent === null ? {} : { lastEvent }),
      durationMs: now() - startedAt,
      hadOutput,
      ...(running.size === 0 ? {} : { runningTools: toolNames() }),
      ...more,
    }
  }

  function toolNames() {
    return [...new Set([...running.values()].map(({ name }) => name))].sort()
  }

  function tell(
    problem: Omit<ProblemInput, "where" | "context">,
    more?: ProblemContext,
  ) {
    report({
      where: "engine.turn",
      peaId,
      turnId,
      stderr: facts.stderr,
      ...problem,
      context: context(more),
    })
  }

  function once(...[problem, more]: Parameters<typeof tell>) {
    if (!reported.has(problem.kind)) {
      reported.add(problem.kind)
      tell(problem, more)
    }
  }

  function tellFailure({ code, httpStatus, detail, ...known }: Failure) {
    const isOrdinary = !known.worthRetrying || known.isExpected
    tell(
      {
        kind: "turn_failed",
        level: isOrdinary ? "warning" : "error",
        detail: detail ?? known.reason,
      },
      {
        ...(code === undefined ? {} : { code }),
        ...(httpStatus === undefined ? {} : { httpStatus }),
      },
    )
  }

  function check() {
    const at = now()
    const quietMs = at - lastEventAt
    if (running.size === 0 && quietMs >= QUIET_MS) {
      const ownMessage = "Nothing came from the CLI for minutes"
      once({ kind: "turn_quiet", level: "warning", ownMessage }, { quietMs })
    }
    for (const { name, since } of running.values()) {
      const toolMs = at - since
      if (!PATIENT_TOOLS.has(name) && toolMs >= SLOW_TOOL_MS) {
        const ownMessage = "A tool has been running for very long"
        once(
          { kind: "tool_slow", level: "warning", ownMessage },
          { tool: name, toolMs },
        )
      }
    }
  }

  const timer = setInterval(check, CHECK_EVERY_MS)

  return {
    check,

    learn: (more: CliFacts) => {
      facts = { ...facts, ...more }
    },

    saw(event: TurnEvent) {
      events += 1
      lastEvent = event.type
      lastEventAt = now()
      if (event.type === "tool_start") {
        running.set(event.id, { name: event.name, since: lastEventAt })
      } else if (event.type === "tool_end") {
        running.delete(event.id)
      } else if (event.type === "failed") {
        ;({ failure } = event)
      } else if (event.type === "finished") {
        finished = true
      }
      hadOutput ||= event.type === "text" || event.type === "tool_start"
    },

    /** Call it once, when the CLI has nothing more to say. */
    end({ wasStopped, hasTimedOut, error }: TurnEnding) {
      clearInterval(timer)
      if (hasTimedOut) {
        const ownMessage = "A turn ran into the time limit and was stopped"
        tell({ kind: "turn_timed_out", ownMessage })
      } else if (wasStopped) {
        return
      } else if (failure) {
        tellFailure(failure)
      } else if (error !== undefined) {
        tell({ kind: "turn_ended_early", error })
      } else if (!finished) {
        const ownMessage = "The CLI went silent before the turn was finished"
        tell({ kind: "turn_ended_early", ownMessage })
      } else if (facts.wasCutShort) {
        const ownMessage = "The CLI called a turn done that was cut short"
        tell({ kind: "turn_ended_early", level: "warning", ownMessage })
      }
      if (running.size > 0) {
        const since = [...running.values()].map((tool) => tool.since)
        const ownMessage = "Tools were still running when the turn ended"
        tell(
          { kind: "tools_cut_off", ownMessage },
          { toolMs: now() - Math.min(...since) },
        )
      }
    },
  }
}
