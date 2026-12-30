import type { ServerEvent } from "@edamame/shared/events"

type Listener = (event: ServerEvent) => void

/** Fans every ServerEvent out to the open SSE connections. */
export function createEventBus() {
  const listeners = new Set<Listener>()
  return {
    publish(event: ServerEvent) {
      for (const listener of listeners) {
        listener(event)
      }
    },
    subscribe(listener: Listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export type EventBus = ReturnType<typeof createEventBus>
