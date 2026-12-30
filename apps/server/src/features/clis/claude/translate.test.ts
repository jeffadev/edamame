import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import { describe, expect, it } from "bun:test"

import type { CliFacts } from "../../engine/cli"
import { createTranslator } from "./translate"

/** Only the fields that are read; the SDK's types have dozens more. */
function message(fields: Record<string, unknown>) {
  return { parent_tool_use_id: null, ...fields } as unknown as SDKMessage
}

function stream(event: Record<string, unknown>, parent: string | null = null) {
  return message({ type: "stream_event", event, parent_tool_use_id: parent })
}

function assistant(id: string, content: unknown[], extra = {}) {
  return message({ type: "assistant", message: { id, content }, ...extra })
}

function init(tools: string[]) {
  return message({ type: "system", subtype: "init", session_id: "s", tools })
}

function translate(...messages: SDKMessage[]) {
  return messages.flatMap(createTranslator())
}

const OK = message({ type: "result", subtype: "success", is_error: false })
const TEXT = { type: "text", text: "hey" }

describe("translating the CLI's messages", () => {
  it("streams text once, though it comes again as a whole", () => {
    const delta = { type: "text_delta", text: "hey" }
    const thinking = { type: "thinking_delta", thinking: "hmm" }
    const events = translate(
      init(["WebSearch", "WebFetch", "mcp__pea__react"]),
      stream({ type: "message_start", message: { id: "m" } }),
      stream({ type: "content_block_delta", delta: thinking }),
      stream({ type: "content_block_delta", delta }),
      stream({ type: "content_block_delta", delta }, "a-subagent"),
      assistant("m", [TEXT]),
      stream({ type: "content_block_stop" }),
      stream({ type: "message_stop" }),
      OK,
    )
    expect(events).toEqual([
      { type: "session", sessionId: "s" },
      { type: "text", delta: "hey" },
      { type: "text_end" },
      { type: "step_end" },
      { type: "finished" },
    ])
  })

  it("passes on text that was never streamed", () => {
    expect(translate(assistant("m", [TEXT]))).toEqual([
      { type: "text", delta: "hey" },
      { type: "text_end" },
      { type: "step_end" },
    ])
  })

  it("reports tools by their bare names, with what they answered", () => {
    const own = { type: "tool_use", id: "1", name: "mcp__pea__react" }
    const search = { type: "tool_use", id: "2", name: "WebSearch" }
    const answer = [{ type: "image" }, { type: "text", text: "a.txt" }]
    const events = translate(
      assistant("m", [
        { ...own, input: { emoji: "x" } },
        { ...search, input: {} },
      ]),
      message({
        type: "user",
        message: {
          content: [
            { type: "tool_result", tool_use_id: "1", content: answer },
            {
              type: "tool_result",
              tool_use_id: "2",
              content: "no",
              is_error: true,
            },
          ],
        },
      }),
      message({ type: "user", message: { content: "just text" } }),
    )
    expect(events).toEqual([
      { type: "tool_start", id: "1", name: "react", input: { emoji: "x" } },
      { type: "tool_start", id: "2", name: "WebSearch", input: {} },
      { type: "tool_end", id: "1", ok: true, output: "[image]\na.txt" },
      { type: "tool_end", id: "2", ok: false, output: "no" },
    ])
  })

  it("refuses to run if the CLI offers tools that touch the host", () => {
    expect(() =>
      translate(init(["WebSearch", "Bash", "mcp__other__x"])),
    ).toThrow("Refusing to run with tools Bash, mcp__other__x")
  })

  it("says how to sign in again, whatever the result adds", () => {
    const events = translate(
      assistant("m", [TEXT], { error: "authentication_failed" }),
      message({ type: "result", subtype: "success", is_error: true }),
    )
    expect(events).toEqual([
      {
        type: "failed",
        failure: {
          reason: expect.stringContaining("claude auth login") as string,
          worthRetrying: false,
          code: "authentication_failed",
          detail: "hey",
        },
      },
      { type: "finished" },
    ])
  })

  it("reports other failures as worth another try", () => {
    function failed(fields: Record<string, unknown>) {
      return translate(message({ type: "result", is_error: true, ...fields }))
    }
    const failure = { worthRetrying: true }
    expect(
      failed({ subtype: "error_during_execution", errors: ["a", "b"] }),
    ).toMatchObject([
      { failure: { ...failure, reason: "Something went wrong: a; b" } },
    ])
    expect(failed({ subtype: "error_max_turns", errors: [] })).toMatchObject([
      {
        failure: {
          reason: "Something went wrong: error_max_turns",
          code: "error_max_turns",
        },
      },
    ])
    expect(failed({ subtype: "success", result: "" })).toMatchObject([
      { failure: { reason: "Something went wrong talking to Claude." } },
    ])
  })

  it("tells how the turn went, also when it was cut short", () => {
    function told(fields: Record<string, unknown>) {
      const facts: CliFacts[] = []
      const read = createTranslator((fact) => facts.push(fact))
      const retry = { attempt: 2, error: "overloaded", error_status: 529 }
      read(message({ type: "system", subtype: "api_retry", ...retry }))
      read(message({ type: "result", subtype: "success", ...fields }))
      return facts
    }
    const retried = { retries: 2, retryCode: "overloaded", httpStatus: 529 }
    const done = { stop_reason: "end_turn", terminal_reason: "completed" }
    expect(told({ num_turns: 4, ...done })).toEqual([
      retried,
      {
        steps: 4,
        stopReason: "end_turn",
        endReason: "completed",
        wasCutShort: false,
      },
    ])
    for (const cut of [
      { stop_reason: "max_tokens" },
      { ...done, terminal_reason: "max_turns" },
    ]) {
      expect(told(cut)).toMatchObject([retried, { wasCutShort: true }])
    }
    expect(told({})).toEqual([retried, { wasCutShort: false }])
  })
})
