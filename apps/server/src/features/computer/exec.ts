import type { ComputerCommand } from "@edamame/shared/computer"
import { z } from "zod"

import { COMPUTER_CONTAINER } from "./container"
import { ComputerUnavailableError } from "./lifecycle"
import { type RuntimeName, spawnRuntime } from "./runtime"

/** Runs inside the computer; see `computer/bin/run-command` for the protocol. */
const WRAPPER = "/usr/local/bin/run-command"
/** On top of the command's own timeout, before we give up on podman. */
const CLIENT_GRACE_MS = 15_000

const resultSchema = z.object({
  exitCode: z.number().nullable(),
  timedOut: z.boolean(),
  cancelled: z.boolean(),
  output: z.string(),
})
export type ExecResult = z.infer<typeof resultSchema>

/** How it ended, for the record. */
export function statusOf(result: ExecResult): ComputerCommand["status"] {
  if (result.timedOut) {
    return "timeout"
  }
  return result.exitCode === 0 && !result.cancelled ? "ok" : "error"
}

export interface ExecRequest {
  command: string
  cwd: string
  home: string
  timeoutSeconds: number
  env: Record<string, string>
  signal: AbortSignal
}

/**
 * Runs one command on the computer. Its stdin stays open for as long as we want
 * the command to live: closing it (a stopped turn, or this server dying)
 * makes the wrapper kill everything the command started.
 */
export async function execInComputer(
  runtime: RuntimeName,
  request: ExecRequest,
): Promise<ExecResult> {
  const { command, cwd, home, env, signal } = request
  signal.throwIfAborted()
  const child = spawnRuntime(runtime, [
    "exec",
    "-i",
    ...["--user", "root"],
    COMPUTER_CONTAINER,
    WRAPPER,
  ])
  const timeout = request.timeoutSeconds
  const line = JSON.stringify({ command, cwd, home, timeout, env })
  void child.stdin.write(`${line}\n`)
  void child.stdin.flush()

  const cancel = () => {
    void child.stdin.end()
  }
  signal.addEventListener("abort", cancel, { once: true })
  const timer = setTimeout(
    () => {
      child.kill("SIGKILL")
    },
    timeout * 1000 + CLIENT_GRACE_MS,
  )
  try {
    const [stdout, stderr] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ])
    await child.exited
    const result = resultSchema.safeParse(parseLine(stdout))
    if (!result.success) {
      throw new ComputerUnavailableError(
        `The computer did not answer: ${stderr.trim() || "no output"}`,
      )
    }
    return result.data
  } finally {
    clearTimeout(timer)
    signal.removeEventListener("abort", cancel)
  }
}

function parseLine(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
