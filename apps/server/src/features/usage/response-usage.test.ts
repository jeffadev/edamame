import { describe, expect, it } from "bun:test"

import { estimateCostUsd } from "./pricing"
import { parseJsonUsage, SseUsageParser } from "./response-usage"

const STREAM = [
  "event: message_start",
  'data: {"type":"message_start","message":{"model":"claude-haiku-5-5","usage":{"input_tokens":2,"cache_creation_input_tokens":1147,"cache_read_input_tokens":300,"cache_creation":{"ephemeral_5m_input_tokens":147,"ephemeral_1h_input_tokens":1000},"output_tokens":1}}}',
  "",
  "event: content_block_delta",
  'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"\\"message_start\\" 🫛 {\\"usage\\":{\\"input_tokens\\":999}}"}}',
  "",
  "event: message_delta",
  'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":56}}',
  "",
  "event: message_stop",
  'data: {"type":"message_stop"}',
  "",
].join("\n")

const EXPECTED = {
  model: "claude-haiku-5-5",
  tokens: {
    inputTokens: 2,
    outputTokens: 56,
    cacheReadTokens: 300,
    cacheWrite5mTokens: 147,
    cacheWrite1hTokens: 1000,
  },
}

describe("SseUsageParser", () => {
  it("combines message_start and message_delta", () => {
    const parser = new SseUsageParser()
    parser.push(new TextEncoder().encode(STREAM))
    expect(parser.result()).toEqual(EXPECTED)
  })

  it("does not care where the bytes are cut", () => {
    const parser = new SseUsageParser()
    for (const byte of new TextEncoder().encode(STREAM)) {
      parser.push(Uint8Array.of(byte))
    }
    expect(parser.result()).toEqual(EXPECTED)
  })

  it("reports the input side when the stream is cut short", () => {
    const parser = new SseUsageParser()
    parser.push(new TextEncoder().encode(STREAM.slice(0, 400)))
    expect(parser.result()?.tokens.cacheReadTokens).toBe(300)
    expect(new SseUsageParser().result()).toBeNull()
  })
})

describe("parseJsonUsage", () => {
  it("reads a non-streaming body and ignores errors", () => {
    const body = JSON.stringify({
      model: "m",
      usage: { input_tokens: 5, output_tokens: 7 },
    })
    expect(parseJsonUsage(body)?.tokens).toMatchObject({
      inputTokens: 5,
      outputTokens: 7,
      cacheWrite5mTokens: 0,
    })
    expect(parseJsonUsage('{"type":"error"}')).toBeNull()
    expect(parseJsonUsage("<html>")).toBeNull()
  })
})

describe("estimateCostUsd", () => {
  const million = {
    inputTokens: 1e6,
    outputTokens: 1e6,
    cacheReadTokens: 1e6,
    cacheWrite5mTokens: 1e6,
    cacheWrite1hTokens: 1e6,
  }

  it("uses list prices and cache write factors", () => {
    expect(estimateCostUsd("claude-opus-5-6", million)).toBeCloseTo(
      4 + 20 + 0.2 + 5 + 8,
    )
    expect(estimateCostUsd("claude-haiku-5-5-20260901", million)).toBeCloseTo(
      0.1 + 0.5 + 0.01 + 0.125 + 0.2,
    )
    expect(estimateCostUsd("gpt-6.2-sol", million)).toBeCloseTo(
      2 + 10 + 0.1 + 2.5 + 4,
    )
  })

  it("prices unknown models like the default", () => {
    expect(estimateCostUsd("claude-next", million)).toBeCloseTo(37.2)
  })
})
