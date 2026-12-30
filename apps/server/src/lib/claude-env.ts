import { homedir } from "node:os"
import { delimiter, dirname } from "node:path"

const SYSTEM_PATH = "/usr/local/bin:/usr/bin:/bin"

/**
 * The whole environment a Claude CLI child gets. Never process.env: the
 * server may run inside a Claude Code session whose CLAUDE* variables (or
 * somebody's API key) must not leak into a pea.
 */
export function claudeEnv(baseUrl?: string): Record<string, string> {
  return {
    HOME: homedir(),
    PATH: [dirname(process.execPath), SYSTEM_PATH].join(delimiter),
    // Only what a turn needs goes out: no usage statistics, no crash reports.
    DISABLE_TELEMETRY: "1",
    DISABLE_ERROR_REPORTING: "1",
    DISABLE_FEEDBACK_COMMAND: "1",
    ...(baseUrl === undefined
      ? {}
      : {
          ANTHROPIC_BASE_URL: baseUrl,
          CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
          DISABLE_AUTOUPDATER: "1",
        }),
  }
}
