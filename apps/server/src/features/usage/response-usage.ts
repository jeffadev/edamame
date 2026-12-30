import { z } from "zod"

import type { TokenCounts } from "./pricing"

const count = z.number().nullish()
const usageSchema = z.object({
  input_tokens: count,
  output_tokens: count,
  cache_read_input_tokens: count,
  cache_creation_input_tokens: count,
  cache_creation: z
    .object({
      ephemeral_5m_input_tokens: count,
      ephemeral_1h_input_tokens: count,
    })
    .nullish(),
})
type Usage = z.infer<typeof usageSchema>

const messageSchema = z.object({
  model: z.string().optional(),
  usage: usageSchema.optional(),
})
const startSchema = z.object({
  type: z.literal("message_start"),
  message: messageSchema,
})
const deltaSchema = z.object({
  type: z.literal("message_delta"),
  usage: usageSchema.optional(),
})

export interface ResponseUsage {
  model: string | null
  tokens: TokenCounts
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function toResponseUsage(model: string | null, usage: Usage): ResponseUsage {
  const written = usage.cache_creation_input_tokens ?? 0
  const oneHour = Math.min(
    usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
    written,
  )
  return {
    model,
    tokens: {
      inputTokens: usage.input_tokens ?? 0,
      outputTokens: usage.output_tokens ?? 0,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWrite5mTokens: written - oneHour,
      cacheWrite1hTokens: oneHour,
    },
  }
}

/** Usage from a non-streaming Messages API response body. */
export function parseJsonUsage(body: string): ResponseUsage | null {
  const parsed = messageSchema.safeParse(parseJson(body))
  return parsed.success && parsed.data.usage
    ? toResponseUsage(parsed.data.model ?? null, parsed.data.usage)
    : null
}

/**
 * Reads usage out of a Messages API event stream as the bytes go by.
 * `message_start` has the input side; each `message_delta` has running totals
 * that replace what came before.
 */
export class SseUsageParser {
  private readonly decoder = new TextDecoder()
  private buffer = ""
  private model: string | null = null
  private usage: Usage | null = null

  push(chunk: Uint8Array) {
    this.buffer += this.decoder.decode(chunk, { stream: true })
    let newline = this.buffer.indexOf("\n")
    while (newline >= 0) {
      this.readLine(this.buffer.slice(0, newline))
      this.buffer = this.buffer.slice(newline + 1)
      newline = this.buffer.indexOf("\n")
    }
  }

  result(): ResponseUsage | null {
    this.readLine(this.buffer)
    this.buffer = ""
    return this.usage ? toResponseUsage(this.model, this.usage) : null
  }

  private readLine(line: string) {
    // Skip the many content deltas without parsing them.
    if (!line.startsWith("data:") || !line.includes('"message_')) {
      return
    }
    const data = parseJson(line.slice("data:".length))
    const start = startSchema.safeParse(data)
    if (start.success) {
      this.model = start.data.message.model ?? null
      this.merge(start.data.message.usage)
      return
    }
    const delta = deltaSchema.safeParse(data)
    if (delta.success) {
      this.merge(delta.data.usage)
    }
  }

  private merge(next: Usage | undefined) {
    const known = Object.entries(next ?? {}).filter(
      ([, value]) => value !== null,
    )
    if (known.length > 0) {
      this.usage = usageSchema.parse({
        ...this.usage,
        ...Object.fromEntries(known),
      })
    }
  }
}
