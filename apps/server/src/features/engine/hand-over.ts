import type { ThreadRepository } from "../thread/repository"
import type { ThreadRow } from "../thread/table"

export interface HandOverDeps {
  peaId: string
  signal: AbortSignal
  threadRepo: Pick<ThreadRepository, "undelivered" | "markDelivered">
  render: (messages: ThreadRow[]) => Promise<string>
  /** How many bubbles the turn has posted so far. */
  bubbleCount: () => number
}

/**
 * Only text can be handed over mid-turn, and a picture has to be seen. It
 * waits for the next turn with all that came after it, to keep the order.
 */
function beforeFirstPicture(messages: ThreadRow[]) {
  const picture = messages.findIndex((message) =>
    message.attachments.some((file) => file.kind === "image"),
  )
  return picture === -1 ? messages : messages.slice(0, picture)
}

/** Gives a running turn the texts that arrive while it works. */
export function createHandOver(deps: HandOverDeps) {
  const { peaId, signal, threadRepo, render, bubbleCount } = deps
  const batches: { ids: string[]; bubblesBefore: number }[] = []
  /** Tools can end side by side: one look at a time, so none is told twice. */
  let line: Promise<unknown> = Promise.resolve()
  let closed = false

  async function take() {
    if (closed || signal.aborted) {
      return null
    }
    const messages = beforeFirstPicture(await threadRepo.undelivered(peaId))
    if (messages.length === 0) {
      return null
    }
    const text = await render(messages)
    const ids = messages.map((message) => message.id)
    await threadRepo.markDelivered(ids, Date.now())
    batches.push({ ids, bubblesBefore: bubbleCount() })
    return text
  }

  return {
    incoming: () => {
      const result = line.then(take)
      line = result.catch(() => undefined)
      return result
    },

    /** Ends it. Returns the texts after which the pea said nothing more. */
    async close() {
      closed = true
      await line
      const total = bubbleCount()
      return batches
        .filter(({ bubblesBefore }) => bubblesBefore === total)
        .flatMap(({ ids }) => ids)
    },
  }
}
