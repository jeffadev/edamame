import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"

describe("peas", () => {
  it("invents an identity, and copes when the model cannot", async () => {
    const t = await createTestApp()
    expect(await t.sprout()).toMatchObject({ name: "Mabel", slug: "mabel" })
    expect(t.fake.questions[0]?.model).toBe("claude-haiku-5-5")
    const { systemPrompt } = t.fake.turns[0] ?? {}
    expect(systemPrompt).toContain("You run on a script, made for tests.")
    t.fake.answer = "sorry, no"
    const second = await t.sprout()
    expect(second.name).not.toBe("Mabel")
    expect(second.name.length).toBeGreaterThan(0)
  })

  it("stops at the limit", async () => {
    const t = await createTestApp({ EDAMAME_MAX_PEAS: "1" })
    await t.sprout()
    expect((await t.call("POST", API.peas, {})).status).toBe(409)
  })

  it("starts a fresh segment when the persona changes, not when pinned", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.call("PATCH", API.pea(pea.id), { pinned: true })
    await t.send(pea.id, "a")
    await t.idle(pea.id)
    expect(t.fake.turns.at(-1)?.resume).not.toBeNull()
    await t.call("PATCH", API.pea(pea.id), { name: "Otis" })
    await t.send(pea.id, "b")
    await t.idle(pea.id)
    expect(t.fake.turns.at(-1)?.resume).toBeNull()
    expect(t.fake.turns.at(-1)?.systemPrompt).toContain("You are Otis")
  })

  it("starts a fresh segment for another model", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.call("PATCH", API.pea(pea.id), { model: "claude-haiku-5-5" })
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    expect(t.fake.turns.at(-1)?.resume).toBeNull()
    expect(t.fake.turns.at(-1)?.pea.model).toBe("claude-haiku-5-5")
  })

  it("composts a pea with everything it had", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.call("POST", API.memories(pea.id), { text: "Likes jazz" })
    expect((await t.call("DELETE", API.pea(pea.id))).status).toBe(204)
    expect(await t.read<Pea[]>(API.peas)).toEqual([])
    expect((await t.call("GET", API.memory(pea.id))).status).toBe(404)
    expect(await t.read(`${API.search}?q=hello`)).toEqual([])
  })
})
