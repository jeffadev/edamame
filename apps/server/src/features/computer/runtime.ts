import { homedir } from "node:os"

import { errorMessage } from "../../lib/text"

export type RuntimeName = "podman" | "docker"

const COMMAND_TIMEOUT_MS = 60_000
const PATH = "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

export interface RunOptions {
  stdin?: string | Uint8Array
  timeoutMs?: number
  onLine?: (line: string) => void
  /**
   * Run in a systemd scope of its own, for commands whose helpers must
   * outlive us (starting a container). As a systemd service, anything we
   * spawn sits in our cgroup and is killed with every restart, including
   * podman's network helper, which would leave the container running with no
   * network.
   */
  ownScope?: boolean
}

export interface RunResult {
  ok: boolean
  stdout: Uint8Array
  stderr: string
}

/** What rootless podman needs to find its storage and user session. */
function runtimeEnv(): Record<string, string> {
  const uid = String(process.getuid?.() ?? 0)
  return {
    HOME: homedir(),
    PATH,
    XDG_RUNTIME_DIR: `/run/user/${uid}`,
    DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${uid}/bus`,
  }
}

async function readLines(
  stream: ReadableStream<Uint8Array>,
  onLine?: (line: string) => void,
) {
  const decoder = new TextDecoder()
  let all = ""
  let partial = ""
  for await (const chunk of stream) {
    const text = decoder.decode(chunk, { stream: true })
    all = (all + text).slice(-20_000)
    if (onLine) {
      const lines = (partial + text).split("\n")
      partial = lines.pop() ?? ""
      lines.forEach(onLine)
    }
  }
  return all
}

export function findRuntime(preferred?: RuntimeName): RuntimeName | null {
  const candidates: RuntimeName[] = preferred
    ? [preferred]
    : ["podman", "docker"]
  return candidates.find((name) => Bun.which(name, { PATH }) !== null) ?? null
}

const SCOPE_BINARY = "systemd-run"
const SCOPE_COMMAND = [
  SCOPE_BINARY,
  "--user",
  "--scope",
  "--quiet",
  "--collect",
]

export function spawnRuntime(
  runtime: RuntimeName,
  args: string[],
  ownScope = false,
) {
  const prefix =
    ownScope && Bun.which(SCOPE_BINARY, { PATH }) !== null ? SCOPE_COMMAND : []
  return Bun.spawn([...prefix, runtime, ...args], {
    env: runtimeEnv(),
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  })
}

/** Runs one podman/docker command to completion. Never throws. */
export async function runRuntime(
  runtime: RuntimeName,
  args: string[],
  { stdin, timeoutMs = COMMAND_TIMEOUT_MS, onLine, ownScope }: RunOptions = {},
): Promise<RunResult> {
  try {
    const child = spawnRuntime(runtime, args, ownScope)
    const timer = setTimeout(() => {
      child.kill("SIGKILL")
    }, timeoutMs)
    if (stdin !== undefined) {
      void child.stdin.write(stdin)
    }
    void child.stdin.end()
    const [stdout, stderr] = await Promise.all([
      onLine
        ? readLines(child.stdout, onLine).then((text) => Buffer.from(text))
        : new Response(child.stdout).bytes(),
      readLines(child.stderr),
    ])
    const exitCode = await child.exited
    clearTimeout(timer)
    return { ok: exitCode === 0, stdout, stderr: stderr.trim() }
  } catch (error) {
    return { ok: false, stdout: new Uint8Array(), stderr: errorMessage(error) }
  }
}
