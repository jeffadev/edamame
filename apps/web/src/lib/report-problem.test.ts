import { describe, expect, it, vi } from "vitest"

import { createMockApi } from "@/lib/mock/mock-api"

async function setup() {
  // Fresh, as it counts what it has sent since the page was opened.
  vi.resetModules()
  const { setApi } = await import("@/lib/api/client")
  const { ApiError } = await import("@/lib/api/api-error")
  const { reportProblem } = await import("./report-problem")
  const send = vi.fn(() => Promise.reject(new Error("offline")))
  setApi({ ...createMockApi(), reportProblem: send })
  return { send, reportProblem, ApiError }
}

describe("reporting what broke in the page", () => {
  it("sends an error once, cut to size, and shrugs when that fails", async () => {
    const { send, reportProblem } = await setup()
    const error = new RangeError("x".repeat(5000))
    reportProblem("web.screen", error)
    reportProblem("web.error", error)
    await Promise.resolve()
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: "web.screen",
        name: "RangeError",
        message: "x".repeat(1000),
      }),
    )
  })

  it("leaves out what is no bug", async () => {
    const { send, reportProblem, ApiError } = await setup()
    for (const ordinary of [
      new ApiError(404, "not_found", "That pea isn’t here."),
      new TypeError("Failed to fetch"),
      Object.assign(new Error("no"), { name: "AbortError" }),
      "just words",
      null,
    ]) {
      reportProblem("web.rejection", ordinary)
    }
    expect(send).not.toHaveBeenCalled()
  })

  it("gives up on an error in a loop", async () => {
    const { send, reportProblem } = await setup()
    for (let index = 0; index < 50; index++) {
      reportProblem("web.error", new Error("again"))
    }
    expect(send).toHaveBeenCalledTimes(10)
  })
})
