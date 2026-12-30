import { describe, expect, it } from "bun:test"

import { createTranslator, readUsage } from "./translate"

function item(step: "started" | "completed", fields: object) {
  return { method: `item/${step}`, params: { item: fields } }
}

function translate(...notifications: { method: string; params: unknown }[]) {
  return notifications.flatMap(createTranslator())
}

function turnEnd(status: string, error: object | null = null) {
  return { method: "turn/completed", params: { turn: { status, error } } }
}

describe("translating what Codex reports", () => {
  it("streams text once, though it comes again as a whole", () => {
    const message = { type: "agentMessage", id: "m", text: "hey" }
    const delta = { itemId: "m", delta: "hey" }
    const events = translate(
      item("started", { type: "userMessage", id: "u" }),
      item("started", { type: "reasoning", id: "r" }),
      item("completed", { type: "reasoning", id: "r" }),
      item("started", { ...message, text: "" }),
      { method: "item/agentMessage/delta", params: delta },
      item("completed", message),
      { method: "thread/status/changed", params: {} },
      turnEnd("completed"),
    )
    expect(events).toEqual([
      { type: "text", delta: "hey" },
      { type: "text_end" },
      { type: "step_end" },
      { type: "finished" },
    ])
  })

  it("passes on text that was never streamed", () => {
    const message = { type: "agentMessage", id: "m", text: "hey" }
    expect(translate(item("completed", message))[0]).toEqual({
      type: "text",
      delta: "hey",
    })
  })

  it("reports the pea's tools with what they answered", () => {
    const call = { type: "dynamicToolCall", id: "1", tool: "react" }
    const contentItems = [
      { type: "inputImage", imageUrl: "data:" },
      { type: "inputText", text: "a.txt" },
    ]
    const events = translate(
      item("started", { ...call, arguments: { emoji: "x" } }),
      item("completed", { ...call, success: true, contentItems }),
      item("completed", { ...call, id: "2", success: false }),
    )
    expect(events).toEqual([
      { type: "tool_start", id: "1", name: "react", input: { emoji: "x" } },
      { type: "tool_end", id: "1", ok: true, output: "[image]\na.txt" },
      { type: "tool_end", id: "2", ok: false, output: "" },
    ])
  })

  it("tells a search from an opened page, once Codex says which", () => {
    const search = { type: "webSearch", id: "1", query: "" }
    const query = "peas"
    const url = "https://example.com/"
    const events = translate(
      item("started", { ...search, action: { type: "other" } }),
      item("completed", { ...search, action: { type: "other" } }),
      item("completed", { ...search, query, action: { type: "search" } }),
      item("completed", {
        ...search,
        query: url,
        action: { type: "openPage", url },
      }),
    )
    const end = {
      type: "tool_end" as const,
      id: "1",
      ok: true,
      output: "",
    }
    expect(events).toEqual([
      { type: "tool_start", id: "1", name: "WebSearch", input: { query } },
      end,
      { type: "tool_start", id: "1", name: "WebFetch", input: { url } },
      end,
    ])
  })

  it("refuses to go on when Codex uses a tool of its own", () => {
    for (const type of ["commandExecution", "fileChange", "mcpToolCall"]) {
      expect(() => translate(item("started", { type, id: "1" }))).toThrow(
        `Refusing to run: Codex used its own ${type}`,
      )
    }
  })

  it("explains known failures and passes on others", () => {
    function failure(message: string, codexErrorInfo: unknown = null) {
      const [event] = translate(turnEnd("failed", { message, codexErrorInfo }))
      return event?.type === "failed" ? event.failure : null
    }
    expect(failure("x", "unauthorized")).toEqual({
      reason: expect.stringContaining("`codex login`") as string,
      worthRetrying: false,
      code: "unauthorized",
      detail: "x",
    })
    expect(failure("x", "usageLimitExceeded")?.reason).toContain("usage limit")
    const status = { responseTooManyFailedAttempts: { httpStatusCode: 429 } }
    expect(failure("x", status)?.reason).toContain("slow down")
    expect(
      failure(
        "The 'm' model is not supported when using Codex with a ChatGPT account.",
      )?.reason,
    ).toContain("cannot use that model")
    expect(failure("odd", { newKind: { some: "thing" } })).toEqual({
      reason: "Something went wrong: odd",
      worthRetrying: true,
      code: "newKind",
      detail: "odd",
    })
    expect(failure("x", status)).toMatchObject({
      code: "responseTooManyFailedAttempts",
      httpStatus: 429,
    })
    expect(failure("odd", "other")?.worthRetrying).toBe(true)
  })

  it("counts cached tokens apart from the rest of the input", () => {
    const last = {
      inputTokens: 100,
      cachedInputTokens: 60,
      cacheWriteInputTokens: 10,
      outputTokens: 5,
    }
    const params = { turnId: "t", tokenUsage: { last } }
    expect(
      readUsage({ method: "thread/tokenUsage/updated", params }),
    ).toMatchObject({
      turnId: "t",
      contextTokens: 100,
      tokens: {
        inputTokens: 30,
        cacheReadTokens: 60,
        cacheWrite5mTokens: 10,
        outputTokens: 5,
      },
    })
    expect(readUsage(turnEnd("completed"))).toBeNull()
  })
})
