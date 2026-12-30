import { afterEach, describe, expect, it, jest } from "bun:test"

import type { ProblemInput } from "../diagnostics/problem"
import type { TurnEvent } from "./cli"
import { createTurnWatch, QUIET_MS, SLOW_TOOL_MS } from "./turn-watch"

const ENDED = { wasStopped: false, hasTimedOut: false }

function start(name: string): TurnEvent {
  return { type: "tool_start", id: name, name, input: { secret: "hunter2" } }
}

function setup() {
  const clock = { now: 1000 }
  const problems: ProblemInput[] = []
  const watch = createTurnWatch({
    report: (problem) => problems.push(problem),
    peaId: "p",
    turnId: "t",
    context: { cli: "claude" },
    now: () => clock.now,
  })
  return { clock, problems, watch, kinds: () => problems.map((p) => p.kind) }
}

afterEach(() => {
  jest.useRealTimers()
})

describe("watching a turn", () => {
  it("notes once that nothing comes any more", () => {
    const { clock, problems, watch } = setup()
    watch.saw({ type: "session", sessionId: "s" })
    clock.now += QUIET_MS - 1
    watch.check()
    expect(problems).toEqual([])
    clock.now += 1
    watch.check()
    clock.now += QUIET_MS
    watch.check()
    expect(problems).toMatchObject([
      {
        kind: "turn_quiet",
        level: "warning",
        context: { cli: "claude", lastEvent: "session", quietMs: QUIET_MS },
      },
    ])
  })

  it("lets a tool take its time, up to a point", () => {
    const { clock, problems, watch } = setup()
    watch.saw(start("computer_exec"))
    clock.now += SLOW_TOOL_MS - 1
    watch.check()
    expect(problems).toEqual([])
    clock.now += 1
    watch.check()
    watch.check()
    expect(problems).toMatchObject([
      {
        kind: "tool_slow",
        context: { tool: "computer_exec", toolMs: SLOW_TOOL_MS },
      },
    ])
  })

  it("does not mind waiting for another pea", () => {
    const { clock, problems, watch } = setup()
    watch.saw(start("pea_message"))
    clock.now += 10 * SLOW_TOOL_MS
    watch.check()
    expect(problems).toEqual([])
  })

  it("looks by itself, until the turn is over", () => {
    jest.useFakeTimers()
    const { clock, kinds, watch } = setup()
    clock.now += QUIET_MS
    jest.advanceTimersByTime(60_000)
    expect(kinds()).toEqual(["turn_quiet"])
    watch.saw(start("computer_exec"))
    watch.saw({ type: "tool_end", id: "computer_exec", ok: true, output: "" })
    watch.saw({ type: "finished" })
    watch.end(ENDED)
    watch.saw(start("computer_exec"))
    clock.now += SLOW_TOOL_MS
    jest.advanceTimersByTime(60_000)
    expect(kinds()).toEqual(["turn_quiet"])
  })

  it("knows the ways a turn ends", () => {
    const early = setup()
    early.watch.end(ENDED)
    expect(early.kinds()).toEqual(["turn_ended_early"])

    const late = setup()
    late.watch.saw(start("WebFetch"))
    late.watch.end({ wasStopped: true, hasTimedOut: true })
    expect(late.kinds()).toEqual(["turn_timed_out", "tools_cut_off"])

    const cut = setup()
    cut.watch.learn({ wasCutShort: true, stopReason: "max_tokens" })
    cut.watch.saw({ type: "finished" })
    cut.watch.end(ENDED)
    expect(cut.problems).toMatchObject([
      {
        kind: "turn_ended_early",
        level: "warning",
        context: { stopReason: "max_tokens" },
      },
    ])

    const stopped = setup()
    stopped.watch.saw(start("WebFetch"))
    stopped.watch.end({ wasStopped: true, hasTimedOut: false })
    expect(stopped.problems).toEqual([])
  })
})
