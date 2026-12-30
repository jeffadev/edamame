import { ConflictError } from "../../lib/errors"
import type { TurnEnd } from "./turn"

/** A pea that was asked may ask one more, who then has to answer alone. */
const MAX_DEPTH = 2
/** Enough to ask every other pea once. */
const MAX_MESSAGES = 12

/** Where a turn stands between the one that started it all and the rest. */
export interface Chain {
  depth: number
  /** Shared by every turn that comes out of the first one. */
  messages: { left: number }
}

export interface PeaRef {
  id: string
  name: string
}

/** The turn that has to answer. */
export interface AskedTurn {
  hasStarted: () => boolean
  cancel: () => void
}

interface Exchange {
  askerId: string
  recipientId: string
  giveUp: (reason: string) => void
}

export interface AskInput {
  asker: PeaRef
  recipient: PeaRef
  chain: Chain
  /** The asker's turn. */
  signal: AbortSignal
}

export function newChain(): Chain {
  return { depth: 0, messages: { left: MAX_MESSAGES } }
}

function failureOf(name: string, { status, reason }: TurnEnd) {
  if (status === "stopped") {
    return `${name} was stopped before answering. Do not ask again on your own.`
  }
  return `${name} could not answer. ${reason ?? "Something went wrong."}`
}

/** Peas waiting for each other's answers: who for whom, and for how long. */
export function createExchanges(timeoutMs: number) {
  const open = new Set<Exchange>()

  /** Whether `peaId` cannot go on before `otherId` does. */
  function waitsFor(peaId: string, otherId: string): boolean {
    return [...open].some(
      ({ askerId, recipientId }) =>
        askerId === peaId &&
        (recipientId === otherId || waitsFor(recipientId, otherId)),
    )
  }

  function assertAllowed({ asker, recipient, chain }: AskInput) {
    if (waitsFor(recipient.id, asker.id)) {
      throw new ConflictError(
        `${recipient.name} is waiting for your answer right now. Put what you have to say in that answer.`,
      )
    }
    if (chain.depth >= MAX_DEPTH) {
      throw new ConflictError(
        "This question has been passed on often enough. Answer with what you know, and say what is missing.",
      )
    }
    if (chain.messages.left <= 0) {
      throw new ConflictError(
        "That is enough messages between peas for one turn. Carry on with what you have.",
      )
    }
  }

  return {
    /** Somebody running is held up until this pea has answered. */
    isAwaited(peaId: string) {
      return [...open].some(({ recipientId }) => recipientId === peaId)
    },

    /** Resolves with the answer. Rejects, and cancels the turn, without one. */
    ask(
      input: AskInput,
      start: (chain: Chain, onEnd: (end: TurnEnd) => void) => AskedTurn,
    ): Promise<string> {
      const { asker, recipient, chain, signal } = input
      signal.throwIfAborted()
      assertAllowed(input)
      chain.messages.left -= 1
      const { promise, resolve, reject } = Promise.withResolvers<string>()

      function settle() {
        clearTimeout(timer)
        signal.removeEventListener("abort", onAbort)
        return open.delete(exchange)
      }
      function giveUp(reason: string) {
        if (settle()) {
          reject(new ConflictError(reason))
          turn.cancel()
        }
      }
      function onAbort() {
        giveUp("Stopped")
      }
      const exchange = { askerId: asker.id, recipientId: recipient.id, giveUp }
      const timer = setTimeout(() => {
        giveUp(
          turn.hasStarted()
            ? `${recipient.name} took too long to answer. Carry on without, or try again later.`
            : `${recipient.name} is still busy with something else. Carry on without, or try again later.`,
        )
      }, timeoutMs)
      signal.addEventListener("abort", onAbort)
      open.add(exchange)

      const next = { depth: chain.depth + 1, messages: chain.messages }
      const turn = start(next, (end) => {
        if (!settle()) {
          return
        }
        if (end.reply === undefined) {
          reject(new ConflictError(failureOf(recipient.name, end)))
        } else {
          resolve(end.reply)
        }
      })
      return promise
    },

    /** The asker's turn is over, so nobody is there for an answer. */
    dropFrom(askerId: string) {
      for (const exchange of [...open]) {
        if (exchange.askerId === askerId) {
          exchange.giveUp("That turn is over")
        }
      }
    },
  }
}
