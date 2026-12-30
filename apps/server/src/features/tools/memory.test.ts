import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool } from "../../test/call-tool"

describe("memory_list", () => {
  it("shows what a pea remembers now, and nobody else's", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const other = await t.sprout()
    const { memory } = t.services
    const input = { text: "Ana plays the cello", pinned: true }
    const saved = await memory.create(pea.id, input, "user")
    await memory.create(other.id, { text: "A secret" }, "user")
    t.fake.script = (request) => callTool(request, "memory_list", {})
    await t.send(pea.id, "tidy up")
    await t.idle(pea.id)
    const last = (await t.items(pea.id)).at(-1)
    const output =
      last?.type === "activity" ? last.activity.outputPreview : null
    expect(output).toStartWith(
      `${saved.id}: Ana plays the cello (fact, pinned, saved `,
    )
    expect(output).not.toContain("secret")
  })
})
