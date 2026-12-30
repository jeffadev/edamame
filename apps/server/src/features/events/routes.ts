import { type ServerEvent, SSE_HEARTBEAT_MS } from "@edamame/shared/events"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { type AppEnv, keepOpen } from "../../lib/request-origin"

const HEARTBEAT = ": hb\n\n"
/** A client this far behind is gone or asleep: drop it, it will refetch. */
const MAX_QUEUED_CHUNKS = 5000

/** The single event stream. No replay: clients refetch after a reconnect. */
function openStream(bus: AppDeps["bus"]) {
  const encoder = new TextEncoder()
  let stop: () => void = () => undefined
  return new ReadableStream<Uint8Array>(
    {
      start(controller) {
        function write(text: string) {
          if ((controller.desiredSize ?? 0) <= 0) {
            stop()
            controller.error(new Error("Client is too slow"))
            return
          }
          controller.enqueue(encoder.encode(text))
        }
        function send(event: ServerEvent) {
          write(`data: ${JSON.stringify(event)}\n\n`)
        }
        const unsubscribe = bus.subscribe(send)
        const heartbeat = setInterval(() => {
          write(HEARTBEAT)
        }, SSE_HEARTBEAT_MS)
        stop = () => {
          unsubscribe()
          clearInterval(heartbeat)
        }
        send({ type: "hello", serverTime: Date.now() })
      },
      cancel() {
        stop()
      },
    },
    new CountQueuingStrategy({ highWaterMark: MAX_QUEUED_CHUNKS }),
  )
}

export function createEventsRoutes({ bus }: Pick<AppDeps, "bus">) {
  return new Hono<AppEnv>().get(API.events, (c) => {
    keepOpen(c)
    return c.body(openStream(bus), 200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    })
  })
}
