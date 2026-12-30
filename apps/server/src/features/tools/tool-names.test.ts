import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { DESCRIPTIONS } from "../engine/tool-descriptions"

describe("the tools of a pea", () => {
  it("are all described, so a shared report may name them", async () => {
    const t = await createTestApp()
    await t.sprout()
    const names = t.fake.turns[0]?.tools.map(({ name }) => name) ?? []
    expect(names.length).toBeGreaterThan(20)
    expect(names.filter((name) => !(name in DESCRIPTIONS))).toEqual([])
  })
})
