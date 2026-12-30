import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type {
  HookInput,
  Options,
  query,
  SDKMessage,
} from "@anthropic-ai/claude-agent-sdk"
import { describe, expect, it, spyOn } from "bun:test"

import type { ConverseRequest } from "../../engine/cli"
import type { PeaRow } from "../../peas/table"
import { createClaudeCli } from "./cli"

const PEA = { id: "p1", name: "Mabel", hue: 1, model: "claude-opus-5-6" }

/** The adapter, with a stand-in for the SDK that keeps what it was given. */
async function setup(tools = ["WebSearch"]) {
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const asked: Options[] = []
  const lines = { open: 0 }
  async function* messages() {
    await Promise.resolve()
    const start = { type: "system", subtype: "init", session_id: "s", tools }
    yield start as unknown as SDKMessage
    const end = { type: "result", subtype: "success", result: "hi" }
    yield end as unknown as SDKMessage
  }
  const runQuery = ({ options }: Parameters<typeof query>[0]) => {
    asked.push(options ?? {})
    return messages() as ReturnType<typeof query>
  }
  const proxy = {
    open: () => {
      lines.open += 1
      return {
        baseUrl: "http://127.0.0.1:1/x",
        close: () => {
          lines.open -= 1
        },
      }
    },
  }
  const cli = createClaudeCli({ claudeBin: "none", dataDir }, proxy, runQuery)

  async function converse(incoming: ConverseRequest["incoming"]) {
    const events = []
    for await (const event of cli.converse({
      pea: PEA as PeaRow,
      turnId: "t1",
      kind: "chat",
      systemPrompt: "",
      prompt: "hi",
      images: [],
      resume: null,
      tools: [
        {
          name: "react",
          description: "",
          shape: {},
          run: () => Promise.resolve({ content: [], isError: false }),
        },
      ],
      abort: new AbortController(),
      onContextTokens: () => undefined,
      incoming,
    })) {
      events.push(event)
    }
    return events
  }

  return { cli, asked, lines, converse }
}

async function runHook(
  options: Options | undefined,
  event: "PreToolUse" | "PostToolUse" | "PostToolUseFailure",
  input: Record<string, unknown> = {},
) {
  const hook = options?.hooks?.[event]?.[0]?.hooks[0]
  const { signal } = new AbortController()
  const fields = { hook_event_name: event, ...input } as unknown as HookInput
  return await hook?.(fields, undefined, { signal })
}

function nothing() {
  return Promise.resolve(null)
}

describe("the Claude CLI", () => {
  it("keeps the host and its user's own setup out of a turn", async () => {
    const { asked, lines, converse } = await setup()
    expect(await converse(nothing)).toEqual([
      { type: "session", sessionId: "s" },
      { type: "finished" },
    ])
    expect(asked[0]).toMatchObject({
      tools: ["WebSearch", "WebFetch"],
      allowedTools: ["WebSearch", "WebFetch", "mcp__pea__react"],
      permissionMode: "dontAsk",
      settingSources: [],
      strictMcpConfig: true,
      skills: [],
      verbatimPrompts: true,
    })
    expect(Object.keys(asked[0]?.mcpServers ?? {})).toEqual(["pea"])
    expect(Object.keys(asked[0]?.env ?? {}).sort()).toContain("HOME")
    expect(lines.open).toBe(0)
  })

  it("stops at once when it comes with a shell", async () => {
    const { lines, converse } = await setup(["WebSearch", "Bash"])
    const error = await converse(nothing).catch(String)
    expect(error).toContain("Refusing to run with tools Bash")
    expect(lines.open).toBe(0)
  })

  it("answers a question without any tools", async () => {
    const { cli, asked } = await setup()
    const model = cli.smallModel
    const question = { model, systemPrompt: "", prompt: "?" }
    const answer = await cli.ask({ pea: PEA, kind: "naming", ...question })
    expect(answer).toBe("hi")
    expect(asked[0]).toMatchObject({ model, tools: [], maxTurns: 1 })
  })

  it("only fetches public addresses", async () => {
    const { asked, converse } = await setup()
    await converse(nothing)
    const output = await runHook(asked[0], "PreToolUse", {
      tool_input: { url: "http://127.0.0.1:7327/" },
    })
    expect(output).toMatchObject({
      hookSpecificOutput: { permissionDecision: "deny" },
    })
    expect(asked[0]?.hooks?.PreToolUse?.[0]?.matcher).toBe("WebFetch")
  })

  it("hands over new texts after any tool, and survives when it cannot", async () => {
    const errors = spyOn(console, "error").mockImplementation(() => undefined)
    try {
      const { asked, converse } = await setup()
      await converse(() => Promise.resolve("<message>hi</message>"))
      await converse(nothing)
      await converse(() => Promise.reject(new Error("the db is gone")))
      expect(asked[0]?.hooks?.PostToolUse?.[0]?.matcher).toBeUndefined()
      expect(await runHook(asked[0], "PostToolUse")).toEqual({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: "<message>hi</message>",
        },
      })
      expect(await runHook(asked[1], "PostToolUse")).toEqual({})
      // A tool that fails reports to its own hook, and that hands over too.
      expect(await runHook(asked[0], "PostToolUseFailure")).toEqual({
        hookSpecificOutput: {
          hookEventName: "PostToolUseFailure",
          additionalContext: "<message>hi</message>",
        },
      })
      expect(asked[0]?.hooks?.PostToolUseFailure?.[0]?.matcher).toBeUndefined()
      expect(await runHook(asked[2], "PostToolUse")).toEqual({})
      expect(errors.mock.calls).toEqual([
        ["Could not hand over new texts:", "the db is gone"],
      ])
    } finally {
      errors.mockRestore()
    }
  })
})
