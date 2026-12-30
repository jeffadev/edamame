/** Passes on what callbacks bring in, in order, to one reader. */
export function createEventQueue<T>() {
  const waiting: T[] = []
  let ended = false
  let failure: Error | null = null
  let wake = Promise.withResolvers<undefined>()

  function ring() {
    wake.resolve(undefined)
    wake = Promise.withResolvers()
  }

  return {
    push(items: T[]) {
      waiting.push(...items)
      ring()
    },

    /** The reader still gets what came in before. */
    end(error?: Error) {
      if (!ended) {
        ended = true
        failure = error ?? null
        ring()
      }
    },

    async *read(): AsyncGenerator<T> {
      for (;;) {
        const next = wake.promise
        yield* waiting.splice(0)
        if (waiting.length > 0) {
          continue
        }
        if (failure) {
          throw failure
        }
        if (ended) {
          return
        }
        await next
      }
    },
  }
}
