import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool } from "../../test/call-tool"
import { loadSkills, parseSkill } from "./catalogue"

describe("skills", () => {
  it("puts principles in the prompt and only lists the rest", async () => {
    const t = await createTestApp()
    await t.sprout()
    const prompt = t.fake.turns[0]?.systemPrompt ?? ""
    const skills = loadSkills()
    expect(skills.some((skill) => skill.always)).toBe(true)
    expect(skills.some((skill) => !skill.always)).toBe(true)
    for (const { name, description, always, body } of skills) {
      expect(prompt.includes(body)).toBe(always)
      expect(prompt.includes(`- ${name}: ${description}`)).toBe(!always)
    }
  })

  it("hands a pea the text of the skill it opens", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = (request) =>
      callTool(request, "use_skill", { name: "ketchup" })
    await t.send(pea.id, "/ketchup")
    await t.idle(pea.id)
    const ketchup = loadSkills().find((skill) => skill.name === "ketchup")
    expect((await t.items(pea.id)).at(-1)).toMatchObject({
      type: "activity",
      activity: {
        title: "used its ketchup skill",
        status: "ok",
        outputPreview: ketchup?.body,
      },
    })
  })

  it("says which skill file is broken", () => {
    const file = "---\nname: a\ndescription: b\n---\n\nDo it.\n"
    expect(parseSkill("a", file)).toEqual({
      name: "a",
      description: "b",
      always: false,
      body: "Do it.",
    })
    expect(() => parseSkill("other", file)).toThrow("Skill other")
    expect(() => parseSkill("a", "Do it.")).toThrow("Skill a")
    expect(() => parseSkill("a", "---\nname: a\n---\nDo it.")).toThrow(
      "Skill a",
    )
  })
})
