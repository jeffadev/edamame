import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp, outline } from "../../test/app"
import {
  failure,
  say,
  sessionStart,
  success,
  useTool,
} from "../../test/fake-cli"

describe("what a pea writes", () => {
  it("shows nothing of a reply until it is whole", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const half = Promise.withResolvers<undefined>()
    t.fake.script = async function* () {
      yield sessionStart("s1")
      const events = [...say("half", " and half")]
      yield* events.slice(0, 1)
      await half.promise
      yield* events.slice(1)
      yield success()
    }
    const text = "  hi *there*\n\nyou "
    t.events.length = 0
    await t.send(pea.id, text)
    await Bun.sleep(30)
    const written = await t.items(pea.id)
    expect(written.at(-1)).toMatchObject({ message: { role: "user", text } })
    expect((await t.read<Pea>(API.pea(pea.id))).status).toBe("typing")
    half.resolve(undefined)
    await t.idle(pea.id)
    expect((await t.items(pea.id)).at(-1)).toMatchObject({
      message: { status: "complete", text: "half and half" },
    })
    expect(t.events.some((event) => event.type === "message.delta")).toBe(false)
  })

  it("sends every paragraph as a text of its own, each one unread", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.call("POST", API.peaRead(pea.id))
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("one", "\n", "\ntw", "o\nstill two")
      yield success()
    }
    await t.send(pea.id, "hi")
    const after = await t.idle(pea.id)
    expect(outline(await t.items(pea.id))).toEqual([
      "pea: hello",
      "user: hi",
      "pea: one",
      "pea: two\nstill two",
    ])
    expect(after.unreadCount).toBe(2)
    expect(after.lastMessage).toMatchObject({ role: "pea" })
  })

  it("sends nothing of a reply that was stopped halfway", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* (request) {
      yield sessionStart("s1")
      yield* [...say("counting: 1 2 3")].slice(0, 1)
      await new Promise((_, reject) => {
        request.abort.signal.addEventListener("abort", () => {
          reject(new Error("aborted"))
        })
      })
    }
    await t.send(pea.id, "count")
    await Bun.sleep(30)
    const signal = t.fake.turns.at(-1)?.abort.signal
    const stopped = await t.call("POST", API.peaStop(pea.id))
    expect(await stopped.json()).toMatchObject({ status: "idle" })
    expect(outline(await t.items(pea.id)).at(-1)).toBe("user: count")
    expect(signal?.aborted).toBe(true)
  })

  it("sends nothing of a turn that failed", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("let me look")
      yield* useTool("computer_exec", { command: "ls" }, "a.txt")
      yield* [...say("it is")].slice(0, 1)
      yield failure("the sky fell")
      yield success()
    }
    await t.send(pea.id, "which file?")
    await t.idle(pea.id)
    const lines = outline(await t.items(pea.id))
    expect(lines.filter((line) => line.startsWith("pea: "))).toEqual([
      "pea: hello",
    ])
    expect(lines.at(-1)).toContain("the sky fell")
  })

  it("sends what came with the last tool call when nothing follows it", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("let me look")
      yield* useTool("computer_exec", { command: "ls" }, "a.txt")
      yield* say("it is a.txt, noted")
      yield* useTool("remember", { text: "a.txt" }, "Saved")
      yield success()
    }
    await t.send(pea.id, "which file?")
    await t.idle(pea.id)
    const texts = outline(await t.items(pea.id)).filter((line) =>
      line.startsWith("pea: "),
    )
    expect(texts).toEqual(["pea: hello", "pea: it is a.txt, noted"])
  })

  it("lets a pea text in the middle of its work, a few times", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const told: string[] = []
    t.fake.script = async function* (request) {
      yield sessionStart("s1")
      const tool = request.tools.find(({ name }) => name === "text_user")
      for (const text of ["this will take a while", "two", "three", "four"]) {
        yield { type: "tool_start", id: text, name: "text_user", input: {} }
        const result = await tool?.run({ text }, text)
        const [content] = result?.content ?? []
        const output = content?.type === "text" ? content.text : ""
        told.push(output)
        yield { type: "tool_end", id: text, ok: !result?.isError, output }
      }
      yield success()
    }
    await t.send(pea.id, "sort my photos")
    const after = await t.idle(pea.id)
    expect(told).toEqual([
      "Sent. Carry on.",
      "Sent. Carry on.",
      "Sent. Carry on.",
      "That is enough texts for now. Put the rest in your reply.",
    ])
    expect(after.lastMessage).toMatchObject({ role: "pea", text: "three" })
  })
})
