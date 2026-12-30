import type { Problem } from "@edamame/shared/problems"
import { API } from "@edamame/shared/routes"
import { describe, expect, it, spyOn } from "bun:test"

import { createTestApp } from "../../test/app"

const REPORT = {
  where: "web.error",
  name: "TypeError",
  message: "x is undefined",
  stack:
    "TypeError: x is undefined\n    at Card (https://pi.example/assets/a.js:1:2)",
}

describe("the problems API", () => {
  it("needs a session", async () => {
    const { call } = await createTestApp({ EDAMAME_AUTH: "on" })
    expect((await call("GET", API.problems)).status).toBe(401)
    expect((await call("DELETE", API.problems)).status).toBe(401)
    expect((await call("POST", API.problems, REPORT)).status).toBe(401)
  })

  it("keeps what broke in a browser, and clears it", async () => {
    const { call, read, problems } = await createTestApp()
    expect((await call("POST", API.problems, REPORT)).status).toBe(204)
    await problems()
    expect(await read<Problem[]>(API.problems)).toMatchObject([
      {
        source: "web",
        kind: "web_error",
        where: "web.error",
        errorName: "TypeError",
        message: "x is undefined",
        stack: "at Card (https://pi.example/assets/a.js:1:2)",
        report: {
          message: null,
          frames: [{ function: "Card", file: "web/assets/a.js", line: 1 }],
        },
      },
    ])
    expect((await call("DELETE", API.problems)).status).toBe(204)
    expect(await read<Problem[]>(API.problems)).toEqual([])
  })

  it("does not keep what a parser quotes", async () => {
    const { call, problems } = await createTestApp()
    const message = 'Unexpected token "hunter2"'
    await call("POST", API.problems, {
      ...REPORT,
      name: "SyntaxError",
      message,
    })
    expect(await problems()).toMatchObject([
      { errorName: "SyntaxError", message: null },
    ])
  })

  it("cuts long reports and refuses odd or huge ones", async () => {
    const { call, problems } = await createTestApp()
    const line = "    at f (https://pi.example/assets/a.js:1:2)\n"
    const long = {
      ...REPORT,
      message: "x".repeat(1500),
      stack: line.repeat(150),
    }
    expect((await call("POST", API.problems, long)).status).toBe(204)
    const [problem] = await problems()
    expect(problem?.message?.length).toBeLessThanOrEqual(500)
    expect(problem?.stack?.split("\n").length).toBeLessThanOrEqual(25)

    const elsewhere = { ...REPORT, where: "engine.turn" }
    expect((await call("POST", API.problems, elsewhere)).status).toBe(400)
    const huge = { ...REPORT, stack: "x".repeat(70_000) }
    expect((await call("POST", API.problems, huge)).status).toBe(413)
    expect(await problems()).toHaveLength(1)
  })

  it("takes only so many in a minute", async () => {
    const { call } = await createTestApp()
    const statuses: number[] = []
    for (let index = 0; index < 21; index++) {
      statuses.push((await call("POST", API.problems, REPORT)).status)
    }
    expect(statuses.slice(0, 20).every((status) => status === 204)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
  })

  it("keeps the pattern of a request that failed, not its address", async () => {
    const log = spyOn(console, "error").mockReturnValue(undefined)
    const { call, services, problems } = await createTestApp()
    services.thread.page = () => Promise.reject(new Error("boom"))
    expect((await call("GET", API.thread("secret-pea"))).status).toBe(500)
    expect((await call("GET", "/api/nothing-here")).status).toBe(404)
    log.mockRestore()
    const kept = await problems()
    expect(kept).toMatchObject([
      {
        kind: "request_failed",
        where: "http.request",
        message: "boom",
        context: { method: "GET", route: API.thread(":peaId") },
      },
    ])
    expect(JSON.stringify(kept)).not.toContain("secret-pea")
  })
})
