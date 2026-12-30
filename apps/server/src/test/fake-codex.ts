import { chmod, mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

/**
 * What stands in for `codex app-server`. Its answer to a turn is decided by
 * the prompt: "tool" calls the tool `look`, "shell" uses a tool of its own,
 * "wait" never ends, "crash" retries once and then dies, anything else is repeated. Asked to resume, it begins
 * with the usage of an earlier turn, like the real one.
 */
const APP_SERVER = `
const send = (message) => process.stdout.write(JSON.stringify(message) + "\\n")
const note = (method, params) => send({ method, params })
const item = (step, fields) => note("item/" + step, { item: fields })
const usage = (turnId, inputTokens) => note("thread/tokenUsage/updated", {
  turnId,
  tokenUsage: { last: { inputTokens, cachedInputTokens: 60, outputTokens: 5 } },
})
const CALL = { type: "dynamicToolCall", id: "call-1", tool: "look", arguments: { at: "sky" } }
function finish(text) {
  item("completed", { type: "agentMessage", id: "m", text })
  usage("now", 100)
  note("turn/completed", { turn: { status: "completed" } })
}
function begin(prompt) {
  if (prompt === "tool") {
    item("started", CALL)
    send({ id: "ask", method: "item/tool/call", params: { callId: CALL.id, tool: CALL.tool, arguments: CALL.arguments } })
  } else if (prompt === "shell") {
    item("started", { type: "commandExecution", id: "c" })
  } else if (prompt === "crash") {
    note("error", { error: { message: "busy", codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: 502 } } }, willRetry: true })
    console.error("out of memory")
    setTimeout(() => process.exit(3), 50)
  } else if (prompt !== "wait") {
    finish(prompt)
  }
}
const methods = {
  initialize: () => ({}),
  "thread/start": () => ({ thread: { id: "session-1" } }),
  "thread/resume": () => {
    usage("before", 999)
    return { thread: { id: "session-1" } }
  },
  "turn/start": () => ({ turn: { id: "now" } }),
  "turn/interrupt": () => ({}),
}
for await (const line of console) {
  const { id, method, params, result } = JSON.parse(line)
  if (id === "ask") {
    item("completed", { ...CALL, success: result.success, contentItems: result.contentItems })
    finish(JSON.stringify(result.contentItems))
  } else if (id !== undefined) {
    send({ id, result: methods[method]() })
    if (method === "turn/start") {
      begin(params.input.at(-1).text)
    }
  }
}
`

/** Writes a pretend Codex CLI into `dir` and returns its path. */
export async function writeFakeCodex(dir: string) {
  await mkdir(dir, { recursive: true })
  const bin = join(dir, "codex")
  await writeFile(
    bin,
    `#!${process.execPath}
const command = process.argv.slice(2).join(" ")
if (command === "--version") {
  console.log("codex-cli 1.2.3")
} else if (command === "login status") {
  console.error("Logged in using ChatGPT")
} else if (command === "debug models --bundled") {
  console.log(JSON.stringify({ models: [{ slug: "gpt-6-luna", tool_mode: "code_mode_only" }] }))
} else {
${APP_SERVER}
}
`,
  )
  await chmod(bin, 0o700)
  return bin
}
