import type { CliHealth } from "@edamame/shared/settings"
import { z } from "zod"

import { claudeEnv } from "../../../lib/claude-env"
import { CLAUDE_LABEL } from "./label"

const CHECK_TIMEOUT_MS = 20_000
const FRESH_MS = 60_000
const VERSION_PATTERN = /\d+\.\d+\.\d+/
const authStatusSchema = z.object({ loggedIn: z.boolean() })

const IDENTITY = { id: "claude", label: CLAUDE_LABEL } as const

async function run(bin: string, args: string[]) {
  const child = Bun.spawn([bin, ...args], {
    env: claudeEnv(),
    stdin: "ignore",
    stdout: "pipe",
    stderr: "ignore",
    timeout: CHECK_TIMEOUT_MS,
  })
  const output = await new Response(child.stdout).text()
  await child.exited
  return output
}

function parseLoggedIn(output: string) {
  try {
    return authStatusSchema.parse(JSON.parse(output)).loggedIn
  } catch {
    return false
  }
}

async function check(bin: string): Promise<CliHealth> {
  try {
    const version = VERSION_PATTERN.exec(await run(bin, ["--version"]))?.[0]
    const loggedIn = parseLoggedIn(await run(bin, ["auth", "status"]))
    return {
      ...IDENTITY,
      installed: true,
      version: version ?? null,
      loggedIn,
      hint: loggedIn
        ? null
        : "The Claude CLI is not signed in. On the machine running edamame, run `claude auth login`.",
    }
  } catch {
    return {
      ...IDENTITY,
      installed: false,
      version: null,
      loggedIn: false,
      hint: `Could not run the Claude CLI (${bin}). Install it, or point EDAMAME_CLAUDE_BIN at it.`,
    }
  }
}

/**
 * Is the CLI usable? Checking starts two processes, so the answer is cached
 * and refreshed in the background: a page load never waits for it twice.
 */
export function createClaudeHealth(bin: string) {
  let latest: CliHealth | null = null
  let checkedAt = 0
  let running: Promise<CliHealth> | null = null

  function refresh() {
    running ??= check(bin).then((health) => {
      latest = health
      checkedAt = Date.now()
      running = null
      return health
    })
    return running
  }

  return async function health(): Promise<CliHealth> {
    if (latest && Date.now() - checkedAt <= FRESH_MS) {
      return latest
    }
    const pending = refresh()
    // Something was wrong last time: wait, so fixing it shows right away.
    return latest?.hint === null ? latest : await pending
  }
}
