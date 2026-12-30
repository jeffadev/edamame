import { ConflictError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import { errorMessage } from "../../lib/text"
import type { Roster } from "../peas/roster"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadService } from "../thread/service"
import { talkingWith } from "./describe-tool"
import { disclose } from "./disclosure"
import { type Chain, createExchanges, newChain, type PeaRef } from "./exchanges"
import { createQueue, hasOwnReason, type Job } from "./queue"
import { needsRollover, type Rollover } from "./rollover"
import type { RunTurn, TurnEnd } from "./turn"

const TURN_LIMIT_MS = 45 * 60_000
const STOPPED_NOTE =
  "You were stopped partway through your last turn. Do not pick it up again unless asked."

const INTERRUPTED_NOTE =
  "The server went down before this was answered. Send it again if it still matters."

interface Running {
  job: Job
  abort: AbortController
  settled: Promise<void>
  timedOut: boolean
}

export interface EngineDeps {
  runTurn: RunTurn
  rollover: Rollover
  roster: Roster
  thread: ThreadService
  threadRepo: ThreadRepository
  maxConcurrentTurns: number
  rotateAtTokens: number
  /** How long a pea waits for another one's answer. */
  peaAnswerMs: number
}

/** Decides which turn runs when: one per pea, a few overall, in order. */
export function createEngine(deps: EngineDeps) {
  const { runTurn, rollover, roster, thread, threadRepo } = deps
  const running = new Map<string, Running>()
  /** Peas whose last turn was stopped, so the next one can say so. */
  const stopped = new Set<string>()
  /** Peas with a status to clear once their work is done. */
  const seen = new Set<string>()
  const exchanges = createExchanges(deps.peaAnswerMs)
  const queue = createQueue()
  let closing = false

  async function run(job: Job, abort: AbortController): Promise<TurnEnd> {
    const { asked } = job.extras
    const { peaId, id: turnId, kind } = job
    const messages = kind === "chat" ? await threadRepo.undelivered(peaId) : []
    if (kind === "chat" && messages.length === 0 && !hasOwnReason(job)) {
      return { status: "ok" }
    }
    // It may have been composted since the other pea found it.
    await roster.require(peaId)
    await roster.setTurn(peaId, "thinking", talkingWith(asked?.by ?? null))
    const ids = messages.map((message) => message.id)
    await threadRepo.markDelivered(ids, Date.now())
    const notes = [
      ...(stopped.delete(peaId) ? [STOPPED_NOTE] : []),
      ...(job.extras.notes ?? []),
    ]
    const extras = { ...job.extras, notes }
    const request = { ...extras, turnId, peaId, kind, messages, abort }
    const outcome = await (asked
      ? disclose(thread, request, asked, () => runTurn(request))
      : runTurn(request))
    if (outcome.status === "stopped") {
      stopped.add(peaId)
      if (closing && !outcome.hasOutput) {
        // Nobody asked for this stop: answer after the restart.
        await threadRepo.markDelivered(ids, null)
      }
    } else if (outcome.reason !== undefined && !asked) {
      await thread.addNote(peaId, "error", outcome.reason, turnId)
    }
    // Handed over mid-turn, but never answered: the waiting turn does that.
    await threadRepo.markDelivered(outcome.unanswered, null)
    const { epoch } = await roster.require(peaId)
    if (
      epoch === outcome.epoch &&
      outcome.status !== "error" &&
      needsRollover(outcome, deps.rotateAtTokens)
    ) {
      rollover.start(peaId)
    }
    return outcome
  }

  async function finish(entry: Running, end: TurnEnd) {
    const { job } = entry
    if (entry.timedOut && !job.extras.asked) {
      const reason = "That took far too long, so it was stopped."
      await thread.addNote(job.peaId, "error", reason, job.id)
    }
    await job.onEnd?.(end)
  }

  /**
   * A text that was handed to the running turn left a waiting one behind.
   * Without this the pea would show as queued for nothing.
   */
  async function dropAnswered(peaId: string) {
    const job = queue.chatOf(peaId)
    if (!job || hasOwnReason(job)) {
      return
    }
    const { texts } = job
    const messages = await threadRepo.undelivered(peaId)
    // Something may have joined it while we looked.
    if (messages.length === 0 && job.texts === texts && !hasOwnReason(job)) {
      queue.remove(job)
    }
  }

  async function execute(entry: Running) {
    const { job, abort } = entry
    const limit = setTimeout(() => {
      entry.timedOut = true
      abort.abort()
    }, TURN_LIMIT_MS)
    let end: TurnEnd
    try {
      end = await run(job, abort)
    } catch (error) {
      console.error("Turn failed:", error)
      const reason = `Something went wrong: ${errorMessage(error)}`
      end = { status: "error", reason }
      if (!job.extras.asked) {
        await thread
          .addNote(job.peaId, "error", reason, job.id)
          .catch(() => undefined)
      }
    } finally {
      clearTimeout(limit)
      exchanges.dropFrom(job.peaId)
    }
    try {
      await finish(entry, end)
      await dropAnswered(job.peaId)
    } catch (error) {
      console.error("Could not finish a turn:", errorMessage(error))
    }
    running.delete(job.peaId)
    await pump()
  }

  /**
   * A turn somebody waits for runs in the place of the one that waits, which
   * is not doing anything. So it can always start, however low the limit is.
   */
  function mayStart({ peaId }: Job) {
    if (running.has(peaId)) {
      return false
    }
    const busy = [...running.keys()].filter((id) => !exchanges.isAwaited(id))
    return exchanges.isAwaited(peaId) || busy.length < deps.maxConcurrentTurns
  }

  /** Starts whatever may start, and shows everyone else as queued or idle. */
  async function pump() {
    const before = new Set(queue.list().map((job) => job.peaId))
    for (const job of closing ? [] : queue.list()) {
      if (mayStart(job)) {
        queue.remove(job)
        const abort = new AbortController()
        const entry: Running = {
          job,
          abort,
          timedOut: false,
          settled: Promise.resolve(),
        }
        running.set(job.peaId, entry)
        entry.settled = execute(entry)
      }
    }
    for (const peaId of before) {
      if (!running.has(peaId) && queue.has(peaId)) {
        await roster.setTurn(peaId, "queued")
      }
    }
    for (const peaId of [...seen]) {
      if (!running.has(peaId) && !queue.has(peaId)) {
        seen.delete(peaId)
        await roster.setTurn(peaId, null)
      }
    }
  }

  function pumpSoon() {
    pump().catch((error: unknown) => {
      console.error("Could not start a turn:", errorMessage(error))
    })
  }

  function enqueue(added: Omit<Job, "texts" | "chain"> & { chain?: Chain }) {
    const job: Job = { chain: newChain(), ...added, texts: 1 }
    queue.add(job)
    seen.add(job.peaId)
    pumpSoon()
    return job
  }

  /** Ends one turn, whether it has started or not. */
  function cancel(job: Job) {
    const entry = running.get(job.peaId)
    if (entry?.job === job) {
      entry.abort.abort()
    } else {
      queue.remove(job)
      pumpSoon()
    }
  }

  return {
    /** The turn a message sent now will be answered in. */
    nextChatTurn(peaId: string) {
      return queue.chatOf(peaId)?.id ?? newId()
    },

    /** Call after saving a user message: a waiting turn picks it up too. */
    enqueueChat(peaId: string, turnId: string) {
      const job = queue.chatOf(peaId)
      if (job) {
        job.texts += 1
      } else {
        enqueue({ id: turnId, peaId, kind: "chat", extras: {} })
      }
    },

    /**
     * Starts a turn to tell the pea something, or lets the turn that is
     * already waiting say it. Held in memory: a restart before that turn
     * starts loses the note.
     */
    enqueueNote(peaId: string, note: string) {
      const job = queue.chatOf(peaId)
      if (job) {
        job.extras.notes = [...(job.extras.notes ?? []), note]
      } else {
        const extras = { notes: [note] }
        enqueue({ id: newId(), peaId, kind: "chat", extras })
      }
    },

    enqueueIntro(peaId: string, sprouted: { by: string; intro: string }) {
      enqueue({ id: newId(), peaId, kind: "chat", extras: { sprouted } })
    },

    enqueueRoutine(
      peaId: string,
      turnId: string,
      routine: { title: string; prompt: string },
      onEnd: (status: TurnEnd["status"]) => Promise<void>,
    ) {
      enqueue({
        id: turnId,
        peaId,
        kind: "routine",
        extras: { routine },
        onEnd: ({ status }) => onEnd(status),
      })
    },

    /**
     * Gives another pea a turn to answer a message, and waits for it. The
     * question ends with the turn that asked, whatever ends that.
     */
    askPea(
      { asker, turnId }: { asker: PeaRef; turnId: string },
      recipient: PeaRef,
      message: string,
    ): Promise<string> {
      const entry = running.get(asker.id)
      if (closing || entry?.job.id !== turnId) {
        return Promise.reject(new ConflictError("That turn is over"))
      }
      const { chain } = entry.job
      const { signal } = entry.abort
      return exchanges.ask(
        { asker, recipient, chain, signal },
        (next, onEnd) => {
          const job = enqueue({
            id: newId(),
            peaId: recipient.id,
            kind: "pea",
            extras: { asked: { by: asker.name, message } },
            chain: next,
            onEnd: (end) => {
              onEnd(end)
              return Promise.resolve()
            },
          })
          return {
            hasStarted: () => running.get(recipient.id)?.job === job,
            cancel: () => {
              cancel(job)
            },
          }
        },
      )
    },

    /** Aborts the running turn, or takes back one that has not started. */
    async stop(peaId: string) {
      const entry = running.get(peaId)
      if (entry) {
        entry.abort.abort()
        await entry.settled
        return
      }
      await queue.drop(peaId)
      await pump()
    },

    /** Stops everything a pea is doing or waiting to do. */
    async remove(peaId: string) {
      await queue.drop(peaId)
      const entry = running.get(peaId)
      entry?.abort.abort()
      await entry?.settled
      stopped.delete(peaId)
      seen.delete(peaId)
    },

    /** After a restart: answer messages nobody got to. */
    async resume() {
      for (const { id, status } of await roster.list()) {
        const last = await threadRepo.latestItem(id)
        // Not retried: the message may be what brought the server down.
        if (status === "idle" && last?.role === "user" && last.deliveredAt) {
          await thread.addNote(id, "error", INTERRUPTED_NOTE)
        }
      }
      const missed = await threadRepo.undelivered()
      for (const peaId of new Set(missed.map((message) => message.peaId))) {
        enqueue({ id: newId(), peaId, kind: "chat", extras: {} })
      }
    },

    async shutDown() {
      closing = true
      const entries = [...running.values()]
      for (const { abort } of entries) {
        abort.abort()
      }
      await Promise.all(entries.map(({ settled }) => settled))
    },
  }
}

export type Engine = ReturnType<typeof createEngine>
