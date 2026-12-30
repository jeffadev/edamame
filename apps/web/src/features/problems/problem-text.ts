import type { Problem, ProblemKind } from "@edamame/shared/problems"

const TITLES: Record<ProblemKind, string> = {
  turn_ended_early: "A pea stopped too early",
  turn_failed: "A pea couldn’t answer",
  turn_retried: "A pea had to start over",
  turn_timed_out: "A pea took too long",
  turn_interrupted: "A restart cut a pea off",
  turn_quiet: "A pea went quiet",
  tools_cut_off: "A pea was cut off halfway",
  tool_slow: "Something a pea did took very long",
  tool_crashed: "Something a pea tried broke",
  internal_error: "Something broke behind the scenes",
  request_failed: "The server couldn’t answer",
  server_crashed: "The server went down",
  web_error: "The app broke on a screen",
}

function isKnown(kind: string): kind is ProblemKind {
  return kind in TITLES
}

export function problemTitle({ kind }: Pick<Problem, "kind">) {
  return isKnown(kind) ? TITLES[kind] : "Something went wrong"
}

export function timesText(count: number) {
  return count === 1 ? "Once" : `${String(count)} times`
}

const CLI_PATTERN = /\bcli\b/i

/** "runningTools" as "Running tools", "cliVersion" as "CLI version". */
export function factLabel(key: string) {
  const words = key.replaceAll(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
  const label = words.charAt(0).toUpperCase() + words.slice(1)
  return label.replace(CLI_PATTERN, "CLI")
}

export function factText(value: unknown): string {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No"
  }
  if (Array.isArray(value)) {
    return value.map(factText).join(", ")
  }
  return typeof value === "string" ? value : JSON.stringify(value)
}
