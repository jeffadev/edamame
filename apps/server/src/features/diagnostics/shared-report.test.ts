import { describe, expect, it } from "bun:test"

import { toPostHogEvent } from "./posthog-sink"
import type { ProblemContext } from "./problem"
import { type Machine, toSharedReport } from "./shared-report"
import type { ProblemRow } from "./table"

const ROOT = "/home/sam/edamame"
const MACHINE: Machine = {
  edamame: "1.2.3",
  bun: "1.5.0",
  platform: "linux",
  arch: "arm64",
  root: ROOT,
}
const PEA_ID = "01a2c8f9-f9ce-70b2-ae95-5295b94a8db2"
const TURN_ID = "01a2c8f9-facb-705a-adc3-6d0146aefe92"

const ROW: ProblemRow = {
  id: "01a2c8f9-aaaa-705a-adc3-6d0146aefe92",
  fingerprint: "f",
  firstSeenAt: 1_790_000_000_000,
  lastSeenAt: 1_790_000_000_001,
  count: 3,
  source: "server",
  level: "error",
  kind: "tool_crashed",
  where: "tools.run",
  errorName: "TypeError",
  message: "x is not a function",
  messageIsOurs: false,
  stack: [
    `at async run (${ROOT}/apps/server/src/features/tools/files.ts:12:7)`,
    `at parse (${ROOT}/node_modules/zod/v4/core/parse.js:30:1)`,
    "at secret (/home/sam/private/thing.ts:1:1)",
    "at processTicksAndRejections (native:7:39)",
  ].join("\n"),
  stderr: "sam@shop.example /home/sam",
  context: {
    cli: "claude",
    cliVersion: "2.1.0",
    model: "claude-opus-5-6",
    turnKind: "chat",
    tool: "computer_exec",
    durationMs: 1200.4,
    live: true,
    errorCode: "ENOENT",
    method: "GET",
    route: "/api/peas/:id",
  },
  peaId: PEA_ID,
  turnId: TURN_ID,
  sharedAt: null,
}

describe("what may be shared of a problem", () => {
  it("is this and nothing else", () => {
    expect(toSharedReport(ROW, MACHINE)).toEqual({
      kind: "tool_crashed",
      where: "tools.run",
      source: "server",
      level: "error",
      errorName: "TypeError",
      message: null,
      count: 3,
      context: {
        cli: "claude",
        cliVersion: "2.1.0",
        model: "claude-opus-5-6",
        turnKind: "chat",
        tool: "computer_exec",
        durationMs: 1200,
        live: true,
      },
      frames: [
        {
          function: "async run",
          file: "apps/server/src/features/tools/files.ts",
          line: 12,
        },
        {
          function: "parse",
          file: "node_modules/zod/v4/core/parse.js",
          line: 30,
        },
        { function: "processTicksAndRejections", file: "native", line: 7 },
      ],
      edamame: "1.2.3",
      bun: "1.5.0",
      platform: "linux",
      arch: "arm64",
    })
  })

  it("has our own words, scrubbed, and nobody else's", () => {
    const message = "Could not reach https://nas.example for sam@shop.example"
    const ours = { ...ROW, message, messageIsOurs: true }
    expect(toSharedReport(ours, MACHINE).message).toBe(
      "Could not reach [url] for [email]",
    )
    expect(toSharedReport({ ...ROW, message }, MACHINE).message).toBeNull()
  })

  it("replaces values it does not know, whatever got into the context", () => {
    const odd = {
      tool: "mcp__nas_of_sam__open",
      runningTools: ["WebSearch", "sams_tool"],
      model: "sams-own-model",
      code: "could not find /home/sam",
      cliVersion: "2.1.0 (sam@nas)",
      exitCode: "137; rm",
      peaName: "Mabel",
    } as unknown as ProblemContext
    expect(toSharedReport({ ...ROW, context: odd }, MACHINE).context).toEqual({
      tool: "other",
      runningTools: ["WebSearch", "other"],
      model: "other",
      code: "other",
      cliVersion: "other",
    })
  })

  it("names files of the web app without where they came from", () => {
    const stack = [
      "at Card (https://pi.tail.example/assets/index-Bx1.js:4:120)",
      "render@https://pi.tail.example/assets/index-Bx1.js:9:1",
      "at https://pi.tail.example/peas/01a2c8f9:3:1",
    ].join("\n")
    const { frames } = toSharedReport({ ...ROW, stack }, MACHINE)
    expect(frames).toEqual([
      { function: "Card", file: "web/assets/index-Bx1.js", line: 4 },
      { function: "render", file: "web/assets/index-Bx1.js", line: 9 },
    ])
  })

  it("keeps everything private out of the event that is sent", () => {
    const private_ = {
      ...ROW,
      errorName: "sam@shop.example",
      message: `Pea ${PEA_ID} at https://shop.example wrote to sam@shop.example from /home/sam/notes.txt`,
    }
    for (const messageIsOurs of [true, false]) {
      const report = toSharedReport({ ...private_, messageIsOurs }, MACHINE)
      const body = JSON.stringify(
        toPostHogEvent(report, { key: "phc_test", installId: "install" }),
      )
      for (const secret of [
        "sam",
        "shop.example",
        "/home",
        PEA_ID,
        TURN_ID,
        ROW.id,
        "ENOENT",
        "/api/",
        "private",
      ]) {
        expect(body).not.toContain(secret)
      }
    }
  })
})
