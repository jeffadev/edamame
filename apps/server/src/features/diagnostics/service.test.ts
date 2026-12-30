import { describe, expect, it, spyOn } from "bun:test"

import { createDb } from "../../db/client"
import { runMigrations } from "../../db/migrate"
import { AppError } from "../../lib/errors"
import { createFakeSink } from "../../test/app"
import type { ProblemInput } from "./problem"
import { createProblemsRepository } from "./repository"
import { createDiagnosticsService, MAX_SHARED_PER_HOUR } from "./service"

const HOUR = 60 * 60_000
const DAY = 24 * HOUR
const START = 1_790_000_000_000
const PROBLEM: ProblemInput = {
  kind: "turn_quiet",
  where: "engine.turn",
  ownMessage: "Nothing came",
}

async function setup(sink = createFakeSink()) {
  const db = createDb(":memory:")
  await runMigrations(db)
  const clock = { now: START }
  const sharing = { current: { installId: "install", since: START - 1 } }
  const repo = createProblemsRepository(db)
  const diagnostics = createDiagnosticsService({
    repo,
    settings: { sharing: () => Promise.resolve(sharing.current) },
    sink,
    cliVersion: () => Promise.resolve("2.1.0"),
    machine: { edamame: "1", bun: "1", platform: "l", arch: "a", root: "/r" },
    now: () => clock.now,
  })

  async function report(problem: ProblemInput = PROBLEM) {
    diagnostics.report(problem)
    await diagnostics.flush()
  }
  return { diagnostics, repo, clock, sharing, sink, report }
}

/** A problem like no other. */
function another(index: number): ProblemInput {
  const code = "x".repeat(index + 1)
  return { ...PROBLEM, context: { code } }
}

describe("keeping problems", () => {
  it("counts a repeat and sends it once", async () => {
    const { diagnostics, clock, sink, report } = await setup()
    await report()
    clock.now += HOUR
    await report()
    expect(await diagnostics.list()).toMatchObject([
      { count: 2, firstSeenAt: START, lastSeenAt: START + HOUR },
    ])
    expect(sink.sent).toHaveLength(1)
  })

  it("counts repeats that come at the same moment", async () => {
    const { diagnostics, report } = await setup()
    diagnostics.report(PROBLEM)
    diagnostics.report(PROBLEM)
    await report()
    expect(await diagnostics.list()).toMatchObject([{ count: 3 }])
  })

  it("begins a new row a day later", async () => {
    const { diagnostics, clock, sink, report } = await setup()
    await report()
    clock.now += DAY + 1
    await report()
    expect(await diagnostics.list()).toHaveLength(2)
    expect(sink.sent).toHaveLength(2)
  })

  it("tells problems with another cause apart", async () => {
    const { diagnostics, report } = await setup()
    await report(another(1))
    await report(another(2))
    await report({ ...PROBLEM, kind: "tool_slow" })
    expect(await diagnostics.list()).toHaveLength(3)
  })

  it("sends only so many in an hour, even when the list is cleared", async () => {
    const { diagnostics, clock, sink, report } = await setup()
    for (let index = 0; index < MAX_SHARED_PER_HOUR + 5; index++) {
      await report(another(index))
    }
    expect(sink.sent).toHaveLength(MAX_SHARED_PER_HOUR)
    await diagnostics.clear()
    await report(another(900))
    expect(sink.sent).toHaveLength(MAX_SHARED_PER_HOUR)
    clock.now += HOUR + 1
    await report(another(901))
    expect(sink.sent).toHaveLength(MAX_SHARED_PER_HOUR + 1)
  })

  it("does not hold on to old ones, or to too many", async () => {
    const { repo, clock, report } = await setup()
    await report()
    const [row] = await repo.list(1)
    if (!row) {
      throw new Error("Nothing was kept")
    }
    for (let index = 0; index < 505; index++) {
      const lastSeenAt = START + index + 1
      await repo.insert({ ...row, id: `extra-${String(index)}`, lastSeenAt })
    }
    await repo.tidy(clock.now)
    const kept = await repo.list(1000)
    expect(kept).toHaveLength(500)
    expect(kept.at(-1)?.id).toBe("extra-5")
    await repo.tidy(clock.now + 31 * DAY)
    expect(await repo.list(1000)).toEqual([])
  })

  it("does not make a problem of a report that did not go out", async () => {
    const warn = spyOn(console, "warn").mockReturnValue(undefined)
    const sink = {
      ...createFakeSink(),
      send: () => Promise.reject(new Error("offline")),
    }
    const { diagnostics, report } = await setup(sink)
    await report()
    expect(await diagnostics.list()).toHaveLength(1)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it("never throws, and says so in the log when it cannot keep one", async () => {
    const log = spyOn(console, "error").mockReturnValue(undefined)
    const { diagnostics, repo, report } = await setup()
    repo.insert = () => Promise.reject(new Error("disk full"))
    await report()
    expect(await diagnostics.list()).toEqual([])
    expect(log.mock.calls).toEqual([["Could not keep a problem:", "disk full"]])
    log.mockRestore()
  })

  it("keeps facts of an error and not what it quotes", async () => {
    const { diagnostics, report } = await setup()
    const error = new Error("Failed query: insert\nparams: hunter2")
    await report({ kind: "internal_error", where: "usage.record", error })
    const parser = new SyntaxError('Unexpected token "hunter2"')
    await report({ ...PROBLEM, error: parser })
    const secret = new Error("Cannot type hunter2")
    await report({
      kind: "tool_crashed",
      where: "tools.run",
      error: secret,
      hidesMessage: true,
    })
    const kept = await diagnostics.list()
    expect(kept).toHaveLength(3)
    expect(JSON.stringify(kept)).not.toContain("hunter2")
    expect(kept[0]?.stack).toContain("service.test.ts")
  })

  it("adds the version of the CLI, and is mild about known answers", async () => {
    const { diagnostics, report } = await setup()
    const error = new AppError(409, "BUSY", "Not now")
    await report({
      kind: "internal_error",
      where: "engine.run",
      error,
      context: { cli: "claude" },
    })
    expect(await diagnostics.list()).toMatchObject([
      { level: "warning", context: { cliVersion: "2.1.0" } },
    ])
  })
})
