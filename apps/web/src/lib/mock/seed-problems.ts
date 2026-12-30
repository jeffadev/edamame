import type { Problem } from "@edamame/shared/problems"

import { DAY, HOUR, MINUTE } from "./seed-peas"

const BASE = {
  source: "server",
  errorName: null,
  message: null,
  stack: null,
  stderr: null,
  sharedAt: null,
} as const
const TURN = {
  cli: "claude",
  cliVersion: "2.1.358",
  model: "claude-opus-5-6",
  turnKind: "chat",
}

/** What the server's `toSharedReport` makes of one, more or less. */
function withReport(
  problem: Omit<Problem, "report">,
  frames: unknown[] = [],
  sharesMessage = true,
): Problem {
  const { kind, where, source, level, errorName, message, context } = problem
  return {
    ...problem,
    report: {
      kind,
      where,
      source,
      level,
      errorName,
      message: sharesMessage ? message : null,
      count: 1,
      context,
      frames,
      edamame: "0.1.0",
      bun: "1.5.0",
      platform: "linux",
      arch: "arm64",
    },
  }
}

export function seedProblems(now: number): Problem[] {
  return [
    withReport({
      ...BASE,
      id: "problem-cut-off",
      kind: "tools_cut_off",
      where: "engine.turn",
      level: "error",
      message: "Tools were still running when the turn ended",
      count: 3,
      firstSeenAt: now - 9 * HOUR,
      lastSeenAt: now - 35 * MINUTE,
      peaId: "pea-otis",
      turnId: "turn-demo-1",
      stderr: "API connection closed, giving up after 3 tries",
      context: {
        ...TURN,
        live: true,
        events: 148,
        lastEvent: "tool_start",
        durationMs: 412_300,
        hadOutput: true,
        runningTools: ["computer_exec"],
        toolMs: 61_200,
        exitCode: 1,
      },
    }),
    withReport(
      {
        ...BASE,
        id: "problem-tool",
        kind: "tool_crashed",
        where: "tools.run",
        level: "error",
        errorName: "TypeError",
        message: "undefined is not an object (evaluating 'page.title')",
        stack:
          "at run (/srv/edamame/apps/server/src/features/tools/browser.ts:88:21)\nat processTicksAndRejections (native:7:39)",
        count: 1,
        firstSeenAt: now - 26 * HOUR,
        lastSeenAt: now - 26 * HOUR,
        peaId: "pea-mabel",
        turnId: "turn-demo-2",
        context: { ...TURN, tool: "browser_read" },
      },
      [
        {
          function: "run",
          file: "apps/server/src/features/tools/browser.ts",
          line: 88,
        },
        { function: "processTicksAndRejections", file: "native", line: 7 },
      ],
      false,
    ),
    withReport({
      ...BASE,
      id: "problem-restart",
      kind: "turn_interrupted",
      where: "engine.restart",
      level: "warning",
      message: "The server went down before a turn was finished",
      count: 1,
      firstSeenAt: now - 4 * DAY,
      lastSeenAt: now - 4 * DAY,
      peaId: "pea-mabel",
      turnId: null,
      context: {},
    }),
  ]
}
