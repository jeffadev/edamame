import { API } from "@edamame/shared/routes"
import type { Settings } from "@edamame/shared/settings"
import { describe, expect, it } from "bun:test"

import { createFakeSink, createTestApp } from "../../test/app"
import { settings } from "../settings/table"
import type { ProblemInput } from "./problem"

const KEY = { EDAMAME_TELEMETRY_KEY: "phc_test" }
const PROBLEM: ProblemInput = {
  kind: "tool_crashed",
  where: "tools.run",
  error: new Error("Mabel broke https://shop.example"),
  context: { tool: "computer_exec" },
  peaId: "pea-1",
}

async function setup(env: Record<string, string> = KEY) {
  const sink = createFakeSink()
  const t = await createTestApp(env, sink)

  async function share(shareDiagnostics: boolean) {
    const response = await t.call("PATCH", API.settings, { shareDiagnostics })
    // Sharing begins the moment after, so that is when things may break.
    await Bun.sleep(2)
    return response
  }

  async function breaks(problem = PROBLEM) {
    t.services.diagnostics.report(problem)
    await t.services.diagnostics.flush()
  }
  return { ...t, sink, share, breaks }
}

describe("sharing problem reports", () => {
  it("is off until somebody turns it on", async () => {
    const { read, sink, breaks, problems } = await setup()
    expect(await read<Settings>(API.settings)).toMatchObject({
      shareDiagnostics: false,
      canShareDiagnostics: true,
    })
    await breaks()
    expect(await problems()).toMatchObject([{ sharedAt: null }])
    expect(sink.sent).toEqual([])
  })

  it("is off without a settings row", async () => {
    const { db, read, sink, breaks } = await setup()
    await db.delete(settings)
    expect(await read<Settings>(API.settings)).toMatchObject({
      shareDiagnostics: false,
    })
    await breaks()
    expect(sink.sent).toEqual([])
  })

  it("sends one report, which is what the list shows", async () => {
    const { sink, share, breaks, problems } = await setup()
    expect(await (await share(true)).json()).toMatchObject({
      shareDiagnostics: true,
    })
    await breaks()
    await breaks()
    const [problem] = await problems()
    expect(sink.sent).toHaveLength(1)
    expect(problem?.count).toBe(2)
    expect(problem?.report).toEqual({ ...sink.sent[0]?.report })
    expect(problem?.sharedAt).toBeNumber()
    expect(JSON.stringify(sink.sent)).not.toContain("Mabel")
    expect(JSON.stringify(sink.sent)).not.toContain("pea-1")
  })

  it("stays off when the environment says so or there is no key", async () => {
    for (const env of [{ ...KEY, EDAMAME_TELEMETRY: "off" }, {}]) {
      const { db, read, sink, share, breaks } = await setup(env)
      expect((await share(true)).status).toBe(409)
      // As after turning it on, and then changing the environment.
      await db
        .update(settings)
        .set({ shareDiagnostics: true, installId: "x", sharingSince: 1 })
      expect(await read<Settings>(API.settings)).toMatchObject({
        shareDiagnostics: false,
        canShareDiagnostics: false,
      })
      await breaks()
      expect(sink.sent).toEqual([])
    }
  })

  it("forgets the id when turned off and takes another one next time", async () => {
    const { db, sink, share, breaks } = await setup()
    await share(true)
    await breaks()
    await share(true)
    await breaks({ ...PROBLEM, context: { tool: "WebFetch" } })
    await share(false)
    expect(await db.select().from(settings)).toMatchObject([
      { shareDiagnostics: false, installId: null, sharingSince: null },
    ])
    await breaks({ ...PROBLEM, context: { tool: "WebSearch" } })
    expect(sink.sent).toHaveLength(2)
    await share(true)
    await breaks()
    const ids = sink.sent.map(({ installId }) => installId)
    expect(ids).toHaveLength(3)
    expect(ids[1]).toBe(ids[0] ?? "")
    expect(ids[2]).not.toBe(ids[0] ?? "")
  })

  it("never sends what broke before", async () => {
    const { sink, share, breaks, problems } = await setup()
    await breaks()
    await share(true)
    expect(sink.sent).toEqual([])
    // The same again is news by now, and counted from here.
    await breaks()
    expect(sink.sent).toMatchObject([{ report: { count: 1 } }])
    expect(await problems()).toHaveLength(2)
  })
})
