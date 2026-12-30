import { CLI_IDS } from "@edamame/shared/models"
import { API } from "@edamame/shared/routes"
import { bootstrapSchema, type Settings } from "@edamame/shared/settings"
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

  it("starts peas on the other CLI only when Claude is signed out", async () => {
    const t = await createTestApp()
    async function defaultModel() {
      return (await t.read<Settings>(API.settings)).defaultModel
    }
    expect(await defaultModel()).toBe("claude-opus-5-6")
    t.fake.loggedIn = false
    expect(await defaultModel()).toBe("gpt-6.2-sol")
    await t.call("PATCH", API.settings, { defaultModel: "claude-haiku-5-5" })
    expect(await defaultModel()).toBe("claude-haiku-5-5")
  })

  it("follows the environment before it looks at the CLIs", async () => {
    const t = await createTestApp({ EDAMAME_DEFAULT_MODEL: "gpt-6-luna" })
    const { defaultModel } = await t.read<Settings>(API.settings)
    expect(defaultModel).toBe("gpt-6-luna")
  })
})
