import { serverEventSchema } from "@edamame/shared/events"
import { API } from "@edamame/shared/routes"

import type { EventHandlers } from "./types"

const RETRY_MIN_MS = 800
const RETRY_MAX_MS = 15_000
/** A stream that slept longer than this may look open but be dead. */
const MAX_SLEEP_MS = 20_000

function parseEvent(data: string) {
  try {
    const parsed = serverEventSchema.safeParse(JSON.parse(data))
    if (parsed.success) {
      return parsed.data
    }
    console.warn("Skipped an event this version doesn't know", parsed.error)
  } catch {
    console.warn("Skipped an event that wasn't JSON")
  }
  return null
}

/**
 * EventSource gives up for good on some failures (a 502 from a restarting
 * server, for one), so retries are ours: close, back off, open a new one.
 * Phones also freeze background tabs, so coming back to the app always checks
 * the stream.
 */
export function subscribeToEvents(handlers: EventHandlers) {
  let source: EventSource | null = null
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let retryMs = RETRY_MIN_MS
  let hiddenAt: number | null = null

  function connect() {
    clearTimeout(retryTimer)
    source?.close()
    const next = new EventSource(API.events)
    source = next
    next.onopen = () => {
      retryMs = RETRY_MIN_MS
      handlers.onOpen()
    }
    next.onmessage = (message: MessageEvent<string>) => {
      const event = parseEvent(message.data)
      if (event) {
        handlers.onEvent(event)
      }
    }
    next.onerror = () => {
      next.close()
      handlers.onDown()
      retryTimer = setTimeout(connect, retryMs)
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS)
    }
  }

  function onWake() {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now()
      return
    }
    const slept = hiddenAt === null ? 0 : Date.now() - hiddenAt
    hiddenAt = null
    if (source?.readyState !== EventSource.OPEN || slept > MAX_SLEEP_MS) {
      connect()
    }
  }

  connect()
  document.addEventListener("visibilitychange", onWake)
  window.addEventListener("online", onWake)
  return () => {
    clearTimeout(retryTimer)
    source?.close()
    document.removeEventListener("visibilitychange", onWake)
    window.removeEventListener("online", onWake)
  }
}
