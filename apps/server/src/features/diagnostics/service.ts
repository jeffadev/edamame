import type { CliId } from "@edamame/shared/models"
import type { Problem, WebProblemInput } from "@edamame/shared/problems"

import { AppError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import { errorMessage } from "../../lib/text"
import type { SettingsService } from "../settings/service"
import {
  cleanName,
  cleanStack,
  clipMessage,
  describeError,
} from "./describe-error"
import { fingerprintOf } from "./fingerprint"
import type { ProblemInput, ReportProblem } from "./problem"
import type { ProblemsRepository } from "./repository"
import { type Machine, toSharedReport } from "./shared-report"
import type { TelemetrySink } from "./sink"
import type { ProblemRow } from "./table"

/** For this long the same problem again is a count, not another row. */
const REPEAT_MS = 24 * 60 * 60_000
const HOUR_MS = 60 * 60_000
/** Reports that may leave this machine in any hour. */
export const MAX_SHARED_PER_HOUR = 30
const LIST_LIMIT = 100
const STDERR_CHARS = 2000
/** Problems waiting to be written down. More than this is a flood. */
const MAX_WAITING = 200
const CLI_VERSION_WAIT_MS = 1000
/** Web errors come from outside, so they are cut before anything else. */
const WEB_STACK_CHARS = 8000

export interface DiagnosticsDeps {
  repo: ProblemsRepository
  settings: Pick<SettingsService, "sharing">
  /** Null when there is nowhere to send reports. */
  sink: TelemetrySink | null
  cliVersion: (id: CliId) => Promise<string | null>
  machine: Machine
  now?: () => number
}

type NewProblem = Omit<ProblemRow, "id" | "fingerprint" | "sharedAt">

function toProblem(input: ProblemInput, at: number): NewProblem {
  const facts =
    input.error === undefined
      ? { errorName: null, message: null, stack: null }
      : describeError(input.error)
  const { code } = facts as { code?: string }
  const detail = input.detail === undefined ? null : clipMessage(input.detail)
  const stderr = input.stderr?.trim().slice(-STDERR_CHARS) ?? ""
  const said = input.hidesMessage ? null : (facts.message ?? detail)
  return {
    firstSeenAt: at,
    lastSeenAt: at,
    count: 1,
    source: "server",
    level:
      input.level ?? (input.error instanceof AppError ? "warning" : "error"),
    kind: input.kind,
    where: input.where,
    errorName: facts.errorName,
    message: input.ownMessage ?? said,
    messageIsOurs: input.ownMessage !== undefined,
    stack: facts.stack,
    stderr: stderr === "" ? null : stderr,
    context: {
      ...input.context,
      ...(code === undefined ? {} : { errorCode: code }),
    },
    peaId: input.peaId ?? null,
    turnId: input.turnId ?? null,
  }
}

/**
 * Writes down what goes wrong, on this machine. Only when the user turned
 * sharing on does a report of it leave, reduced by `toSharedReport`.
 */
export function createDiagnosticsService(deps: DiagnosticsDeps) {
  const { repo, settings, sink, cliVersion, machine, now = Date.now } = deps
  /** One at a time, so that two of the same find each other. */
  let line: Promise<void> = Promise.resolve()
  let waiting = 0
  const sending = new Set<Promise<void>>()
  /** Kept here too: clearing the list must not make room for more. */
  let sentAt: number[] = []

  async function sentLately(at: number) {
    sentAt = sentAt.filter((time) => time > at - HOUR_MS)
    return Math.max(sentAt.length, await repo.sharedSince(at - HOUR_MS))
  }

  async function withCliVersion(problem: NewProblem): Promise<NewProblem> {
    const { cli } = problem.context
    if (cli === undefined) {
      return problem
    }
    const version = await Promise.race([
      cliVersion(cli),
      Bun.sleep(CLI_VERSION_WAIT_MS).then(() => null),
    ]).catch(() => null)
    return version === null
      ? problem
      : { ...problem, context: { ...problem.context, cliVersion: version } }
  }

  /** At most one try each. That it failed is not one more problem. */
  async function share(row: ProblemRow, installId: string) {
    const at = now()
    if (!sink || (await sentLately(at)) >= MAX_SHARED_PER_HOUR) {
      return
    }
    sentAt.push(at)
    await repo.markShared(row.id, at)
    const sent = sink
      .send(toSharedReport(row, machine), installId)
      .catch((error: unknown) => {
        console.warn("Could not share a problem report:", errorMessage(error))
      })
      .finally(() => {
        sending.delete(sent)
      })
    sending.add(sent)
  }

  async function save(problem: NewProblem) {
    const at = problem.firstSeenAt
    const fingerprint = fingerprintOf(problem)
    const before = await settings.sharing()
    // What was there before sharing began is never sent, so it counts apart.
    const since = Math.max(at - REPEAT_MS, before?.since ?? 0)
    const known = await repo.findSince(fingerprint, since)
    if (known) {
      await repo.repeat(known.id, at)
      return
    }
    const row: ProblemRow = {
      ...(await withCliVersion(problem)),
      id: newId(),
      fingerprint,
      sharedAt: null,
    }
    await repo.insert(row)
    await repo.tidy(at)
    // Asked again: it may have been turned off just now.
    const sharing = await settings.sharing()
    if (sharing && at > sharing.since) {
      await share(row, sharing.installId)
    }
  }

  function add(make: () => NewProblem) {
    try {
      if (waiting >= MAX_WAITING) {
        console.error("Too many problems at once: one was not kept")
        return
      }
      const problem = make()
      waiting += 1
      line = line
        .then(() => save(problem))
        .catch((error: unknown) => {
          console.error("Could not keep a problem:", errorMessage(error))
        })
        .finally(() => {
          waiting -= 1
        })
    } catch (error) {
      console.error("Could not keep a problem:", String(error))
    }
  }

  const report: ReportProblem = (input) => {
    add(() => toProblem(input, now()))
  }

  return {
    report,

    /** Something that broke in a browser, in its own words. */
    reportFromWeb({ where, name, message, stack }: WebProblemInput) {
      // A parser quotes what it could not read.
      const hidesMessage = name === "SyntaxError"
      const input = { where, detail: message, hidesMessage }
      add(() => ({
        ...toProblem({ kind: "web_error", ...input }, now()),
        source: "web",
        errorName: cleanName(name),
        stack:
          stack === null
            ? null
            : cleanStack(stack.slice(0, WEB_STACK_CHARS), message),
      }))
    },

    /** Newest first, each with all that a shared report of it would have. */
    async list(): Promise<Problem[]> {
      return (await repo.list(LIST_LIMIT)).map((row) => {
        const { fingerprint: _, messageIsOurs: __, ...problem } = row
        return {
          ...problem,
          context: { ...problem.context },
          // It goes out the first time, so that is the count it has.
          report: { ...toSharedReport({ ...row, count: 1 }, machine) },
        }
      })
    },

    clear: () => repo.clear(),

    /** Resolves once everything reported so far is written and sent. */
    async flush() {
      await line
      await Promise.all(sending)
    },
  }
}

export type DiagnosticsService = ReturnType<typeof createDiagnosticsService>
