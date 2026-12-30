import type { Chain } from "./exchanges"
import type { TurnEnd, TurnRequest } from "./turn"
import type { TurnExtras } from "./turn-context"

export interface Job {
  id: string
  peaId: string
  kind: TurnRequest["kind"]
  extras: Partial<TurnExtras>
  /** How many texts it was asked to answer since it was queued. */
  texts: number
  chain: Chain
  onEnd?: (end: TurnEnd) => Promise<void>
}

/** Whether a chat turn is worth running without a new message. */
export function hasOwnReason({ extras }: Job) {
  return extras.sprouted !== undefined || (extras.notes ?? []).length > 0
}

/** The turns that have not started yet, oldest first. */
export function createQueue() {
  let jobs: Job[] = []

  function remove(job: Job) {
    jobs = jobs.filter((other) => other !== job)
  }

  return {
    remove,
    list: () => [...jobs],
    has: (peaId: string) => jobs.some((job) => job.peaId === peaId),
    add(job: Job) {
      jobs.push(job)
    },

    /** The turn that will answer the user, if one waits. */
    chatOf(peaId: string) {
      return jobs.find((job) => job.peaId === peaId && job.kind === "chat")
    },

    /** Takes back everything a pea has not started yet. */
    async drop(peaId: string) {
      const dropped = jobs.filter((job) => job.peaId === peaId)
      jobs = jobs.filter((job) => job.peaId !== peaId)
      for (const job of dropped) {
        await job.onEnd?.({ status: "stopped" })
      }
    },
  }
}
