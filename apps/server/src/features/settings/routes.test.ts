import { CLI_IDS } from "@edamame/shared/models"
import { API } from "@edamame/shared/routes"
import { bootstrapSchema } from "@edamame/shared/settings"
import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"

describe("bootstrap", () => {
  it("has every CLI, and Claude once more for pages from before", async () => {
    const t = await createTestApp()
    const bootstrap = bootstrapSchema.parse(await t.read(API.bootstrap))
    expect(bootstrap.clis.map(({ id }) => id)).toEqual([...CLI_IDS])
    expect(bootstrap.claude).toEqual(
      bootstrap.clis.find(({ label }) => label === "Fake"),
    )
    expect(bootstrap.claude?.loggedIn).toBe(true)
  })
})
