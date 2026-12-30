import type { Place, ReportProblem } from "../diagnostics/problem"
import type { Roster } from "../peas/roster"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadService } from "../thread/service"
import type { Job } from "./queue"

const INTERRUPTED_NOTE =
  "The server went down before this was answered. Send it again if it still matters."

export interface InterruptedDeps {
  roster: Roster
  thread: ThreadService
  threadRepo: ThreadRepository
  report: ReportProblem
}

/** Says so where a turn was cut off before it said a word. */
async function noteInterrupted(deps: InterruptedDeps) {
  const { roster, thread, threadRepo, report } = deps
  for (const { id, status } of await roster.list()) {
    const last = await threadRepo.latestItem(id)
    // Not retried: the message may be what brought the server down.
    if (status === "idle" && last?.role === "user" && last.deliveredAt) {
      await thread.addNote(id, "error", INTERRUPTED_NOTE)
      report({
        kind: "turn_interrupted",
        where: "engine.restart",
        level: "warning",
        ownMessage: "The server went down before a turn was finished",
        peaId: id,
      })
    }
  }
}

/** The peas with texts that never reached a turn, which they still can. */
export async function pickUpAfterRestart(deps: InterruptedDeps) {
  await noteInterrupted(deps)
  const missed = await deps.threadRepo.undelivered()
  return new Set(missed.map(({ peaId }) => peaId))
}

/** For what breaks around a turn. What breaks in one, its watch reports. */
export function createJobReporter(report: ReportProblem) {
  return (where: Place, error: unknown, job?: Job) => {
    report({
      kind: "internal_error",
      where,
      error,
      ...(job && {
        context: { turnKind: job.kind },
        peaId: job.peaId,
        turnId: job.id,
      }),
    })
  }
}
