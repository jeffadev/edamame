import { randomBytes } from "node:crypto"

import { z } from "zod"

import { errorMessage } from "../../lib/text"
import {
  parseJsonUsage,
  type ResponseUsage,
  SseUsageParser,
} from "./response-usage"
import type { UsageService, UsageSource } from "./service"

export const PROXY_PREFIX = "/proxy"
const UPSTREAM = "https://api.anthropic.com"
const MESSAGES_PATH = "/v1/messages"
const EVENT_STREAM = "text/event-stream"
const HUNG_UP_STATUS = 499
const SECRET_BYTES = 32
/** Connection-level headers, and encodings that fetch already undid. */
export const DROPPED_REQUEST_HEADERS = ["host", "accept-encoding", "connection"]
export const DROPPED_RESPONSE_HEADERS = [
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
]

const requestSchema = z.object({
  model: z.string().default("unknown"),
  tools: z.array(z.object({ name: z.string().optional() })).default([]),
})

export interface ProxyTurn extends UsageSource {
  /** Once aborted, the CLI gets no further answer from the model. */
  signal?: AbortSignal
  /** Tool-name prefix that marks the main conversation's requests. */
  mainToolPrefix?: string
  /** The live context size, after each request of the main conversation. */
  onContextTokens?: (tokens: number) => void
}

/** Wraps a body so `onChunk` sees every chunk without delaying any. */
function observe(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: Uint8Array) => void,
  onEnd: (hungUp: boolean) => void,
) {
  const reader = body.getReader()
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          onEnd(false)
          controller.close()
          return
        }
        onChunk(value)
        controller.enqueue(value)
      } catch (error) {
        onEnd(true)
        controller.error(error)
      }
    },
    async cancel(reason) {
      onEnd(true)
      await reader.cancel(reason)
    },
  })
}

function parseRequest(body: ArrayBuffer | undefined) {
  try {
    return requestSchema.parse(JSON.parse(new TextDecoder().decode(body)))
  } catch {
    return requestSchema.parse({})
  }
}

export function without(headers: Headers, names: string[]) {
  return [...headers].filter(([name]) => !names.includes(name))
}

/**
 * Forwards the CLI's model calls to Anthropic untouched and records what
 * they used. Only turns the server opened itself are served, under a path
 * that starts with a secret made at startup.
 */
export function createUsageProxy(usage: UsageService, port: number) {
  const secret = randomBytes(SECRET_BYTES).toString("hex")
  const turns = new Map<string, ProxyTurn>()

  function recordUsage(
    turn: ProxyTurn,
    request: z.infer<typeof requestSchema>,
    response: ResponseUsage,
    timing: { startedAt: number; status: number },
  ) {
    const { inputTokens, cacheReadTokens, ...rest } = response.tokens
    const prefix = turn.mainToolPrefix
    if (
      prefix !== undefined &&
      request.tools.some((tool) => tool.name?.startsWith(prefix))
    ) {
      turn.onContextTokens?.(
        inputTokens +
          cacheReadTokens +
          rest.cacheWrite5mTokens +
          rest.cacheWrite1hTokens,
      )
    }
    const { peaId, peaName, hue, turnId, kind } = turn
    usage
      .record(
        { peaId, peaName, hue, turnId, kind },
        request.model,
        response,
        timing,
      )
      .catch((error: unknown) => {
        console.error("Could not record usage:", errorMessage(error))
      })
  }

  function meter(turn: ProxyTurn, body: ArrayBuffer | undefined) {
    const startedAt = Date.now()
    const request = parseRequest(body)
    return (upstream: Response, stream: ReadableStream<Uint8Array>) => {
      const isSse = upstream.headers.get("content-type")?.includes(EVENT_STREAM)
      const sse = new SseUsageParser()
      const chunks: Uint8Array[] = []
      return observe(
        stream,
        (chunk) => {
          if (isSse) {
            sse.push(chunk)
          } else {
            chunks.push(chunk)
          }
        },
        (hungUp) => {
          const response = isSse
            ? sse.result()
            : parseJsonUsage(Buffer.concat(chunks).toString("utf8"))
          if (response) {
            const status = hungUp ? HUNG_UP_STATUS : upstream.status
            recordUsage(turn, request, response, { startedAt, status })
          }
        },
      )
    }
  }

  return {
    secret,

    /** Lets one turn's CLI process through until `close` is called. */
    open(turn: ProxyTurn) {
      turns.set(turn.turnId, turn)
      return {
        baseUrl: `http://127.0.0.1:${String(port)}${PROXY_PREFIX}/${secret}/${turn.peaId}/${turn.turnId}`,
        close: () => {
          turns.delete(turn.turnId)
        },
      }
    },

    find(peaId: string, turnId: string) {
      const turn = turns.get(turnId)
      return turn?.peaId === peaId && !turn.signal?.aborted ? turn : undefined
    },

    async forward(turn: ProxyTurn, request: Request, pathAndQuery: string) {
      const body = request.body ? await request.arrayBuffer() : undefined
      const isMessages =
        request.method === "POST" &&
        pathAndQuery.split("?")[0] === MESSAGES_PATH
      const wrap = isMessages ? meter(turn, body) : null
      const upstream = await fetch(UPSTREAM + pathAndQuery, {
        method: request.method,
        headers: without(request.headers, DROPPED_REQUEST_HEADERS),
        redirect: "manual",
        signal: turn.signal
          ? AbortSignal.any([request.signal, turn.signal])
          : request.signal,
        ...(body ? { body } : {}),
      })
      const stream =
        upstream.body && wrap ? wrap(upstream, upstream.body) : upstream.body
      return new Response(stream, {
        status: upstream.status,
        headers: without(upstream.headers, DROPPED_RESPONSE_HEADERS),
      })
    },
  }
}

export type UsageProxy = ReturnType<typeof createUsageProxy>
