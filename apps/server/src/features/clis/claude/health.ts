import type { CliHealth } from "@edamame/shared/settings"
import { z } from "zod"

import { claudeEnv } from "../../../lib/claude-env"
import { cachedHealth } from "../cached-health"
import { CLAUDE_LABEL } from "./label"

const CHECK_TIMEOUT_MS = 20_000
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

export function createClaudeHealth(bin: string) {
  return cachedHealth(() => check(bin))
}
