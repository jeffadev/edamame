import { describe, expect, it, spyOn } from "bun:test"

import { AppError } from "../../lib/errors"
import { createTestApp } from "../../test/app"
import { callTool } from "../../test/call-tool"
import {
  failure,
  say,
  sessionStart,
  success,
  useTool,
} from "../../test/fake-cli"

const SECRET = "hunter2"

describe("problems with turns", () => {
  it("keeps nothing when all goes well", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    expect(await t.problems()).toEqual([])
  })

  it("keeps a stream that ends before the turn does", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* (request) {
      await Promise.resolve()
      yield sessionStart("s")
      yield* say(SECRET)
      request.onFacts?.({ stderr: "out of memory", exitCode: 137, retries: 2 })
      yield* [...useTool("WebFetch", { url: SECRET }, "")].slice(0, 1)
    }
    await t.send(pea.id, SECRET)
    await t.idle(pea.id)
    const kept = await t.problems()
    const context = {
      cli: "claude",
      cliVersion: "1.2.3",
      model: pea.model,
      turnKind: "chat",
      live: true,
      hadOutput: true,
      events: 5,
      lastEvent: "tool_start",
      runningTools: ["WebFetch"],
      exitCode: 137,
      retries: 2,
    }
    expect(kept.map(({ kind }) => kind).sort()).toEqual([
      "tools_cut_off",
      "turn_ended_early",
    ])
    for (const problem of kept) {
      expect(problem).toMatchObject({
        level: "error",
        peaId: pea.id,
        stderr: "out of memory",
        context,
      })
      expect(problem.context.durationMs).toBeNumber()
      expect(problem.report).not.toContainKey("stderr")
    }
    expect(JSON.stringify(kept)).not.toContain(SECRET)
  })

  it("keeps the code of a failure, and whether starting over helped", async () => {
    const warn = spyOn(console, "warn").mockReturnValue(undefined)
    const t = await createTestApp()
    const pea = await t.sprout()
    let runs = 0
    t.fake.script = async function* () {
      await Promise.resolve()
      runs += 1
      if (runs === 1) {
        yield {
          type: "failed",
          failure: {
            reason: "Something went wrong: odd",
            worthRetrying: true,
            code: "error_during_execution",
            httpStatus: 529,
            detail: "odd",
          },
        }
        return
      }
      yield sessionStart("s2")
      yield* say("better")
      yield success()
    }
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    warn.mockRestore()
    const kept = await t.problems()
    const code = "error_during_execution"
    expect(kept.toSorted((a, b) => (a.kind < b.kind ? -1 : 1))).toMatchObject([
      {
        kind: "turn_failed",
        level: "error",
        message: "odd",
        context: { code, httpStatus: 529 },
        report: { message: null },
      },
      {
        kind: "turn_retried",
        level: "warning",
        context: { code, retryWorked: true, live: true },
      },
    ])
  })

  it("is mild about a known cause", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield {
        type: "failed",
        failure: { reason: "Sign in", worthRetrying: false, code: "auth" },
      }
    }
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    expect(await t.problems()).toMatchObject([
      { kind: "turn_failed", level: "warning", context: { code: "auth" } },
    ])
  })

  it("takes a stop by the user for what it is", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const started = Promise.withResolvers<undefined>()
    t.fake.script = async function* (request) {
      yield sessionStart("s")
      yield* [...useTool("WebFetch", {}, "")].slice(0, 1)
      started.resolve(undefined)
      await new Promise((resolve) => {
        request.abort.signal.addEventListener("abort", resolve)
      })
      yield failure("aborted")
    }
    await t.send(pea.id, "hi")
    await started.promise
    await t.services.engine.stop(pea.id)
    expect(await t.problems()).toEqual([])
  })

  it("keeps a bug in a tool, and not a tool that says no", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const { computer } = t.services
    const args = { command: SECRET }
    for (const [error, count] of [
      [new AppError(409, "BUSY", "Not now"), 0],
      [new Error("x is not a function"), 1],
    ] as const) {
      computer.exec = () => Promise.reject(error)
      t.fake.script = (request) => callTool(request, "computer_exec", args)
      await t.send(pea.id, "go")
      await t.idle(pea.id)
      expect(await t.problems()).toHaveLength(count)
    }
    const kept = await t.problems()
    expect(kept).toMatchObject([
      {
        kind: "tool_crashed",
        where: "tools.run",
        errorName: "Error",
        message: "x is not a function",
        context: { tool: "computer_exec", model: pea.model },
        report: { message: null },
      },
    ])
    expect(JSON.stringify(kept)).not.toContain(SECRET)
  })

  it("keeps that a restart cut a turn off", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    // What a crash leaves behind: a text that was handed over, and no answer.
    t.fake.script = async function* () {
      await Promise.resolve()
      yield success()
    }
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    await t.services.engine.resume()
    expect(await t.problems()).toMatchObject([{ kind: "turn_interrupted" }])
  })
})
