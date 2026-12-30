import type { CliHealth } from "@edamame/shared/settings"

import { cachedHealth } from "../cached-health"
import { type Homes, runCodex } from "./home"
import { CODEX_LABEL } from "./label"

const VERSION_PATTERN = /\d+\.\d+\.\d+/
const IDENTITY = { id: "codex", label: CODEX_LABEL } as const

/**
 * Only a ChatGPT login counts. An API key is billed per token, and peas never
 * do that behind the user's back.
 */
function hintFor(status: string) {
  if (/using ChatGPT/i.test(status)) {
    return null
  }
  return /API key/i.test(status)
    ? "The Codex CLI is signed in with an API key. On the machine running edamame, run `codex login` and sign in with ChatGPT."
    : "The Codex CLI is not signed in. On the machine running edamame, run `codex login`."
}

async function check(
  bin: string,
  homes: Pick<Homes, "open">,
): Promise<CliHealth> {
  try {
    const home = await homes.open("scratch")
    const { stdout } = await runCodex(bin, home, ["--version"])
    const status = await runCodex(bin, home, ["login", "status"])
    // It answers on stderr.
    const hint = hintFor(status.stdout + status.stderr)
    return {
      ...IDENTITY,
      installed: true,
      version: VERSION_PATTERN.exec(stdout)?.[0] ?? null,
      loggedIn: hint === null,
      hint,
    }
  } catch {
    return {
      ...IDENTITY,
      installed: false,
      version: null,
      loggedIn: false,
      hint: `Could not run the Codex CLI (${bin}). Install it, or point EDAMAME_CODEX_BIN at it.`,
    }
  }
}

export function createCodexHealth(bin: string, homes: Pick<Homes, "open">) {
  return cachedHealth(() => check(bin, homes))
}
