import { lstat, mkdtemp, readdir, readFile, readlink } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it, spyOn } from "bun:test"
import { z } from "zod"

import { writeFakeCodex } from "../../../test/fake-codex"
import type {
  CliFacts,
  CliTool,
  ConverseRequest,
  TurnEvent,
} from "../../engine/cli"
import type { PeaRow } from "../../peas/table"
import { createCodexCli } from "./cli"
import { createCodexGateway } from "./gateway"

const PEA = { id: "p1", name: "Mabel", hue: 1, model: "gpt-6-luna" }

function nothing() {
  return Promise.resolve(null)
}

/** The adapter, with a stand-in for the Codex CLI. */
async function setup() {
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const codexBin = await writeFakeCodex(join(dataDir, "bin"))
  const calls: unknown[] = []
  const contexts: number[] = []
  const recorded: unknown[] = []
  const usage = {
    record: (
      ...[source, , { tokens }]: [object, string, { tokens: object }]
    ) => {
      recorded.push({ ...source, ...tokens })
      return Promise.resolve()
    },
  }
  const config = { codexBin, dataDir, port: 1 }
  const cli = createCodexCli(config, createCodexGateway(), usage)
  const look: CliTool = {
    name: "look",
    description: "Look",
    shape: { at: z.string() },
    run: (args, callId) => {
      calls.push([args, callId])
      return Promise.resolve({
        content: [
          { type: "text", text: "blue" },
          { type: "image", data: "AAAA", mimeType: "image/png" },
        ],
        isError: false,
      })
    },
  }

  async function converse(
    prompt: string,
    options: Partial<ConverseRequest> = {},
    onEvent: (event: TurnEvent) => void = () => undefined,
  ) {
    const events: TurnEvent[] = []
    for await (const event of cli.converse({
      pea: PEA as PeaRow,
      turnId: "t1",
      kind: "chat",
      systemPrompt: "You are Mabel.",
      prompt,
      images: [],
      resume: null,
      tools: [look],
      abort: new AbortController(),
      onContextTokens: (tokens) => contexts.push(tokens),
      incoming: nothing,
      ...options,
    })) {
      events.push(event)
      onEvent(event)
    }
    return events
  }

  const home = (name: string) => join(dataDir, "codex", name)
  return { cli, look, home, calls, contexts, recorded, converse }
}

function textOf(events: TurnEvent[]) {
  return events
    .map((event) => (event.type === "text" ? event.delta : ""))
    .join("")
}

const SESSION: TurnEvent = { type: "session", sessionId: "session-1" }

describe("the Codex CLI", () => {
  it("runs the pea's tools, and hands over texts with their result", async () => {
    const { converse, calls } = await setup()
    const events = await converse("tool", {
      incoming: () => Promise.resolve("<message>hi</message>"),
    })
    expect(calls).toEqual([[{ at: "sky" }, "call-1"]])
    expect(events.slice(0, 3)).toEqual([
      SESSION,
      { type: "tool_start", id: "call-1", name: "look", input: { at: "sky" } },
      { type: "tool_end", id: "call-1", ok: true, output: "blue\n[image]" },
    ])
    expect(JSON.parse(textOf(events))).toEqual([
      { type: "inputText", text: "blue" },
      { type: "inputImage", imageUrl: "data:image/png;base64,AAAA" },
      { type: "inputText", text: "<message>hi</message>" },
    ])
    expect(events.at(-1)).toEqual({ type: "finished" })
  })

  it("goes on when handing over fails", async () => {
    const errors = spyOn(console, "error").mockImplementation(() => undefined)
    try {
      const { converse } = await setup()
      const events = await converse("tool", {
        incoming: () => Promise.reject(new Error("the db is gone")),
      })
      expect(events.at(-1)).toEqual({ type: "finished" })
      expect(errors.mock.calls).toEqual([
        ["Could not hand over new texts:", "the db is gone"],
      ])
    } finally {
      errors.mockRestore()
    }
  })

  it("records what this turn used, not what an earlier one did", async () => {
    const { converse, contexts, recorded } = await setup()
    await converse("one")
    await converse("two", { resume: "session-1" })
    expect(contexts).toEqual([100, 100])
    expect(recorded[1]).toMatchObject({
      peaId: "p1",
      turnId: "t1",
      inputTokens: 40,
      cacheReadTokens: 60,
      outputTokens: 5,
    })
    expect(recorded).toHaveLength(2)
  })

  it("wants a fresh session when the tools have changed", async () => {
    const { converse, look } = await setup()
    await converse("one")
    const resume = "session-1"
    expect((await converse("two", { resume }))[0]).toEqual(SESSION)
    const tools = [{ ...look, description: "Look closely" }]
    for (const options of [{ resume, tools }, { resume: "unknown" }]) {
      expect(await converse("three", options)).toMatchObject([
        { type: "failed", failure: { worthRetrying: true } },
      ])
    }
  })

  it("stops at once when Codex uses a tool of its own", async () => {
    const { converse } = await setup()
    expect(await converse("shell").catch(String)).toContain(
      "Refusing to run: Codex used its own commandExecution",
    )
  })

  it("tells what it knows when Codex dies", async () => {
    const { converse } = await setup()
    let facts: CliFacts = {}
    const onFacts = (more: CliFacts) => {
      facts = { ...facts, ...more }
    }
    const error = await converse("crash", { onFacts }).catch(String)
    expect(error).toContain("Codex stopped early")
    expect(facts).toEqual({
      retries: 1,
      retryCode: "responseStreamDisconnected",
      httpStatus: 502,
      exitCode: 3,
      stderr: "out of memory\n",
    })
  })

  it("stops when asked to", async () => {
    const { converse } = await setup()
    const abort = new AbortController()
    const events = await converse("wait", { abort }, () => {
      setTimeout(() => {
        abort.abort()
      }, 50)
    })
    expect(events).toEqual([SESSION])
  })

  it("says so when Codex is too old for the model", async () => {
    const { converse } = await setup()
    const pea = { ...PEA, model: "gpt-6.2-sol" } as PeaRow
    expect(await converse("hi", { pea })).toMatchObject([
      { type: "failed", failure: { worthRetrying: false } },
    ])
  })

  it("answers a question", async () => {
    const { cli } = await setup()
    const model = cli.smallModel
    const question = { model, systemPrompt: "", prompt: "hm" }
    expect(await cli.ask({ pea: PEA, kind: "naming", ...question })).toBe("hm")
  })

  it("links to the login, never copies it, and forgets all else", async () => {
    const { cli, converse, home } = await setup()
    await converse("one")
    const login = join(home("p1"), "auth.json")
    expect((await lstat(login)).isSymbolicLink()).toBe(true)
    expect(await readlink(login)).toBe(join(homedir(), ".codex", "auth.json"))
    const settings = await readFile(join(home("p1"), "config.toml"), "utf8")
    expect(settings).toContain("features.shell_tool = false")
    const catalog = await readFile(join(home("p1"), "models.json"), "utf8")
    expect(JSON.parse(catalog)).toMatchObject({
      models: [
        {
          slug: "gpt-6-luna",
          shell_type: "disabled",
          apply_patch_tool_type: null,
          tool_mode: "direct",
        },
      ],
    })
    await cli.forget("p1")
    expect(await readdir(join(home("p1"), ".."))).toEqual([])
  })

  it("tells whether it is there and signed in", async () => {
    const { cli } = await setup()
    expect(await cli.health()).toEqual({
      id: "codex",
      label: "Codex",
      installed: true,
      version: "1.2.3",
      loggedIn: true,
      hint: null,
    })
    const config = { codexBin: "/no/codex", dataDir: tmpdir(), port: 1 }
    const usage = { record: () => Promise.resolve() }
    const missing = createCodexCli(config, createCodexGateway(), usage)
    expect(await missing.health()).toMatchObject({
      installed: false,
      hint: expect.stringContaining("EDAMAME_CODEX_BIN") as string,
    })
  })
})
