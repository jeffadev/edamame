import { describe, expect, it } from "bun:test"

import { createPostHogSink } from "./posthog-sink"
import type { SharedReport } from "./shared-report"

const REPORT: SharedReport = {
  kind: "turn_ended_early",
  where: "engine.turn",
  source: "server",
  level: "error",
  errorName: null,
  message: null,
  count: 1,
  context: { cli: "codex", exitCode: 137 },
  frames: [
    { function: "run", file: "apps/server/src/index.ts", line: 3 },
    { function: null, file: "node_modules/hono/dist/hono.js", line: null },
  ],
  edamame: "1.2.3",
  bun: "1.5.0",
  platform: "linux",
  arch: "arm64",
}
const OPTIONS = { key: "phc_test", host: "https://reports.example" }

describe("sending a report to PostHog", () => {
  it("posts the report and the random id, once", async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const sink = createPostHogSink(OPTIONS, (url, init) => {
      calls.push({ url, init })
      return Promise.resolve(new Response("{}"))
    })
    await sink.send(REPORT, "install-1")
    expect(calls).toHaveLength(1)
    const [call] = calls
    expect(call?.url).toBe("https://reports.example/i/v0/e/")
    expect(call?.init).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/json" },
      redirect: "error",
    })
    expect(call?.init.signal).toBeInstanceOf(AbortSignal)
    expect(JSON.parse(call?.init.body as string)).toEqual({
      api_key: "phc_test",
      event: "$exception",
      distinct_id: "install-1",
      properties: {
        ...REPORT,
        $process_person_profile: false,
        $geoip_disable: true,
        $exception_list: [
          {
            type: "turn_ended_early",
            value: "turn_ended_early in engine.turn",
            mechanism: { handled: true, synthetic: false },
            stacktrace: {
              type: "raw",
              frames: [
                {
                  platform: "custom",
                  lang: "javascript",
                  function: "run",
                  filename: "apps/server/src/index.ts",
                  lineno: 3,
                  resolved: true,
                  in_app: true,
                },
                {
                  platform: "custom",
                  lang: "javascript",
                  function: "?",
                  filename: "node_modules/hono/dist/hono.js",
                  resolved: true,
                  in_app: false,
                },
              ],
            },
          },
        ],
      },
    })
  })

  it("fails when PostHog says no, and does not try again", async () => {
    let calls = 0
    const sink = createPostHogSink(OPTIONS, () => {
      calls += 1
      return Promise.resolve(new Response("", { status: 503 }))
    })
    const error = await sink.send(REPORT, "install-1").catch(String)
    expect(error).toContain("503")
    expect(calls).toBe(1)
  })
})
