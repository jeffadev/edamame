import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool } from "../../test/call-tool"

async function update(input: Record<string, unknown>) {
  const t = await createTestApp()
  const mabel = await t.sprout({ name: "Mabel" })
  const otis = await t.sprout({ name: "Otis" })
  t.fake.script = (request) => callTool(request, "pea_update", input)
  await t.send(mabel.id, "go on")
  await t.idle(mabel.id)
  const last = (await t.items(mabel.id)).findLast(
    (item) => item.type === "activity",
  )
  const activity = last?.type === "activity" ? last.activity : null
  const names = (await t.services.roster.list()).map((pea) => pea.name)
  return { t, mabel, otis, activity, names: names.sort() }
}

describe("pea_update", () => {
  it("renames another pea, and says so in that pea's thread", async () => {
    const { t, otis, activity, names } = await update({
      pea: "otis",
      name: "Obi",
    })
    expect(names).toEqual(["Mabel", "Obi"])
    expect(activity?.title).toBe("edited otis's contact card")
    expect(activity?.outputPreview).toBe("Otis is now called Obi.")
    const notes = (await t.items(otis.id)).flatMap((item) =>
      item.type === "message" && item.message.noteKind === "pea_renamed"
        ? [item.message.text]
        : [],
    )
    expect(notes).toEqual(["Otis is now called Obi"])
  })

  it("lets a pea change itself", async () => {
    const { t, mabel, activity } = await update({
      pea: "Mabel",
      name: "Ida",
      purpose: "You sort the post.",
    })
    expect(activity?.outputPreview).toBe(
      "You are now called Ida. Changed: purpose.",
    )
    const after = await t.services.roster.get(mabel.id)
    expect([after.name, after.purpose]).toEqual(["Ida", "You sort the post."])
  })

  it("gives a pea a new look, and only when asked", async () => {
    const { t, otis, activity } = await update({ pea: "Otis", new_look: true })
    expect(activity?.outputPreview).toBe("Changed: look.")
    const after = await t.services.roster.get(otis.id)
    expect(after.avatarSeed).not.toBe(otis.avatarSeed)
    expect(after.hue).not.toBe(otis.hue)
    const kept = await update({ pea: "Otis", new_look: false })
    expect(kept.activity?.outputPreview).toStartWith("Say what to change")
  })

  it("refuses a name another pea has", async () => {
    const { activity, names } = await update({ pea: "Otis", name: "mabel" })
    expect(activity?.outputPreview).toStartWith("Another pea is called mabel")
    expect(names).toEqual(["Mabel", "Otis"])
  })

  it("wants to know what to change, and whom", async () => {
    const nothing = await update({ pea: "Otis" })
    expect(nothing.activity?.outputPreview).toStartWith("Say what to change")
    const nobody = await update({ pea: "Senna", name: "Sena" })
    expect(nobody.activity?.outputPreview).toBe(
      "There is no pea called Senna. There is: Mabel, Otis.",
    )
  })
})
