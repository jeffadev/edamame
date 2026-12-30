import { z } from "zod"

import packageJson from "../../../../package.json"
import { clip, errorMessage, oneLine } from "../../../lib/text"
import type { CliFacts } from "../../engine/cli"
import { codexEnv } from "./home"

const STDERR_CHARS = 2000
const DETAIL_CHARS = 300
const EXIT_WAIT_MS = 1000

const messageSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).optional(),
})

export interface CodexNotification {
  method: string
  params: unknown
}

export interface AppServerOptions {
  bin: string
  home: string
  cwd: string
  /** Opens the gateway to the model. */
  key: string
  onNotification: (notification: CodexNotification) => void
  /** Codex asks us something, such as to run a tool. */
  onRequest: (request: CodexNotification) => Promise<unknown>
  /** It is gone, or makes no sense. Not called after `stop`. */
  onExit: (error: Error, facts: CliFacts) => void
}

async function* lines(stream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  let rest = ""
  for await (const chunk of stream) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n")
    rest = parts.pop() ?? ""
    yield* parts.filter((line) => line.trim() !== "")
  }
}

/** One `codex app-server` child: JSON messages, a line each, both ways. */
export async function startAppServer(options: AppServerOptions) {
  const { bin, home, cwd, key, onNotification, onRequest, onExit } = options
  const child = Bun.spawn([bin, "app-server"], {
    env: codexEnv(bin, home, key),
    cwd,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  })
  const waiting = new Map<number, PromiseWithResolvers<unknown>>()
  let lastId = 0
  let stopped = false
  let stderr = ""
  let exitCode: number | undefined

  async function write(message: object) {
    await child.stdin.write(`${JSON.stringify(message)}\n`)
    await child.stdin.flush()
  }

  function send(message: object) {
    if (!stopped) {
      // It fails only when Codex is gone, and then `read` says so.
      write(message).catch(() => undefined)
    }
  }

  function request(method: string, params: object) {
    lastId += 1
    const answer = Promise.withResolvers<unknown>()
    waiting.set(lastId, answer)
    send({ id: lastId, method, params })
    return answer.promise
  }

  async function answerRequest(id: string | number, asked: CodexNotification) {
    try {
      send({ id, result: await onRequest(asked) })
    } catch (error) {
      send({ id, error: { code: -32_000, message: errorMessage(error) } })
    }
  }

  function receive(line: string) {
    const { id, method, params, result, error } = messageSchema.parse(
      JSON.parse(line),
    )
    if (method !== undefined) {
      if (id === undefined) {
        onNotification({ method, params })
      } else {
        void answerRequest(id, { method, params })
      }
      return
    }
    const answer = waiting.get(Number(id))
    waiting.delete(Number(id))
    if (error) {
      answer?.reject(new Error(error.message))
    } else {
      answer?.resolve(result)
    }
  }

  function end(error: Error) {
    if (!stopped) {
      onExit(error, {
        stderr,
        ...(exitCode === undefined ? {} : { exitCode }),
      })
    }
    for (const answer of waiting.values()) {
      answer.reject(error)
    }
    waiting.clear()
  }

  async function read() {
    for await (const line of lines(child.stdout)) {
      receive(line)
    }
    // Its output closes a moment before the process is gone.
    exitCode = await Promise.race([
      child.exited,
      Bun.sleep(EXIT_WAIT_MS).then(() => undefined),
    ])
    const detail = clip(oneLine(stderr), DETAIL_CHARS)
    throw new Error(`Codex stopped early. ${detail}`.trim())
  }

  async function readErrors() {
    const decoder = new TextDecoder()
    for await (const chunk of child.stderr) {
      const text = decoder.decode(chunk, { stream: true })
      stderr = (stderr + text).slice(-STDERR_CHARS)
    }
  }

  function stop() {
    stopped = true
    child.kill()
    return child.exited
  }

  readErrors().catch(() => undefined)
  read().catch((error: unknown) => {
    end(error instanceof Error ? error : new Error(String(error)))
  })

  try {
    await request("initialize", {
      clientInfo: { name: "edamame", version: packageJson.version },
      // For tools that are ours to run, and a turn without an environment.
      capabilities: { experimentalApi: true },
    })
  } catch (error) {
    await stop()
    throw error
  }
  send({ method: "initialized" })
  return { request, stop }
}

export type AppServer = Awaited<ReturnType<typeof startAppServer>>
