import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"

describe("GET /health", () => {
  it("reports ok when the database answers", async () => {
    const { app } = await createTestApp()
    const res = await app.request("/health")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ok" })
  })
})
