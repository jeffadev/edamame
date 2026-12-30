import { homedir, userInfo } from "node:os"

import { cliPath } from "./cli-path"

/**
 * In a long turn the CLI tells the model that "the user hasn't heard from you in
 * a while", and then a pea texts its progress, whatever its own rules say. It
 * has no switch for that, and 0 means the default, so: practically never.
 * These two are not documented. If peas start to narrate again after a CLI
 * update, look for "silent_turn_reminder" in their session files.
 */
const NO_PROGRESS_REMINDERS = {
  CLAUDE_CODE_SILENT_TURN_REMINDER_SECONDS: "86400",
  CLAUDE_CODE_SILENT_TURN_REMINDER_TURNS: "100000",
}

/**
 * The whole environment a Claude CLI child gets. Never process.env: the
 * server may run inside a Claude Code session whose CLAUDE* variables (or
 * somebody's API key) must not leak into a pea.
 */
export function claudeEnv(
  baseUrl?: string,
  platform: NodeJS.Platform = process.platform,
): Record<string, string> {
  return {
    HOME: homedir(),
    PATH: cliPath(platform),
    // On a Mac its login is in the Keychain, under the name of the user.
    ...(platform === "darwin" ? { USER: userInfo().username } : {}),
    // Only what a turn needs goes out: no usage statistics, no crash reports.
    DISABLE_TELEMETRY: "1",
    DISABLE_ERROR_REPORTING: "1",
    DISABLE_FEEDBACK_COMMAND: "1",
    ...NO_PROGRESS_REMINDERS,
    ...(baseUrl === undefined
      ? {}
      : {
          ANTHROPIC_BASE_URL: baseUrl,
          CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
          DISABLE_AUTOUPDATER: "1",
        }),
  }
}
