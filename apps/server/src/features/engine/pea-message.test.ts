import { describe, expect, it } from "bun:test"

import { say } from "../../test/fake-cli"
import { answer, asks, setup, use } from "../../test/peas-talking"

describe("a pea asking another", () => {
  it("gets the answer, even when only one turn may run", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, "senna")
    t.scripts.Senna = () => answer("Tuesday")
    await t.talk("Mabel")
    expect(t.results).toEqual(["Tuesday"])
    expect(await t.thread("Mabel")).toEqual([
      "user: go",
      "[communicated with Senna: ok]",
      "pea: done",
    ])
    const [asked] = t.fake.turns.slice(1)
    expect(asked).toMatchObject({ resume: `session-${t.id("Senna")}` })
    expect(asked?.prompt).toContain(
      '<pea_message from="Mabel">What about it, senna?</pea_message>',
    )
  })

  it("shows it in the other thread, without texting the user", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      yield* use(request, "memory_list", {})
      yield* say("Tuesday")
    }
    t.events.length = 0
    await t.talk("Mabel")
    const senna = await t.idle(t.id("Senna"))
    expect(await t.thread("Senna")).toEqual([
      "[communicated with Mabel: ok]",
      "[went over its memories: ok]",
    ])
    expect(senna.unreadCount).toBe(0)
    expect(senna.lastMessage?.text).toBe("hello")
    const line = (await t.items(t.id("Senna")))[1]
    expect(line).toMatchObject({
      activity: {
        kind: "pea",
        tool: "pea_message",
        input: { from: "Mabel", message: "What about it, Senna?" },
        outputPreview: "Tuesday",
      },
    })
    const doing = t.events.flatMap((event) =>
      event.type === "pea.updated" ? [event.pea.statusDetail] : [],
    )
    expect(doing).toContain("talking with Senna")
    expect(doing).toContain("talking with Mabel")
  })

  it("remembers the exchange when a fresh segment starts", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = () => answer("Tuesday")
    await t.talk("Mabel")
    await t.idle(t.id("Senna"))
    await t.services.settings.adoptPromptVersion(99)
    await t.talk("Senna")
    const prompt = t.prompts("Senna").at(-1)
    expect(prompt).toContain("Mabel to Senna: What about it, Senna?")
    expect(prompt).toContain("Senna to Mabel: Tuesday")
  })

  it("lets the other pea text the user while it answers, but only once", async () => {
    const t = await setup(["Mabel", "Senna"])
    const told: string[] = []
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      yield* use(request, "text_user", { text: "Dinner is at 7" }, told)
      yield* use(request, "text_user", { text: "Or at 8" }, told)
      yield* say("told them")
    }
    await t.talk("Mabel")
    const senna = await t.idle(t.id("Senna"))
    expect(await t.thread("Senna")).toEqual([
      "[communicated with Mabel: ok]",
      "[sent a text: ok]",
      "pea: Dinner is at 7",
      "[sent a text: error]",
    ])
    expect(senna.unreadCount).toBe(1)
    expect(told).toEqual([
      "Sent to the user. Now answer Mabel.",
      "You have texted them already this turn.",
    ])
  })

  it("does not bother the user for help from there", async () => {
    const t = await setup(["Mabel", "Senna"])
    const told: string[] = []
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      yield* use(request, "ask_for_help", { reason: "a captcha" }, told)
      yield* say("I need a hand with a captcha")
    }
    await t.talk("Mabel")
    expect(told[0]).toContain("You are answering Mabel")
    expect((await t.idle(t.id("Senna"))).unreadCount).toBe(0)
  })

  it("says who there is when the name is wrong, and refuses itself", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, "Otis", "mabel")
    await t.talk("Mabel")
    expect(t.results).toEqual([
      "There is no pea called Otis. There is: Senna.",
      "That is you. Name another pea.",
    ])
    expect(await t.thread("Mabel")).toContain(
      "[tried to talk with Otis: error]",
    )
    expect(t.prompts("Senna")).toEqual([])
  })
})

describe("waiting for each other", () => {
  it("refuses to ask back, directly or through a third pea", async () => {
    const t = await setup(["Mabel", "Senna", "Otis"])
    const refused: string[] = []
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      const input = { message: "you first" }
      yield* use(request, "pea_message", { pea: "Mabel", ...input }, refused)
      yield* use(request, "pea_message", { pea: "Otis", ...input }, refused)
      yield* say("ok")
    }
    t.scripts.Otis = async function* (request) {
      const input = { pea: "Mabel", message: "hey" }
      yield* use(request, "pea_message", input, refused)
      yield* say("fine")
    }
    await t.talk("Mabel")
    const waits = "Mabel is waiting for your answer right now."
    expect(refused[0]).toStartWith(waits)
    expect(refused[1]).toStartWith(waits)
    expect(refused[2]).toBe("fine")
    expect(t.results).toEqual(["ok"])
  })

  it("does not pass a question on for ever", async () => {
    const t = await setup(["Mabel", "Senna", "Otis", "Noor"])
    const refused: string[] = []
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = asks(t, "Otis")
    t.scripts.Otis = asks({ results: refused }, "Noor")
    await t.talk("Mabel")
    expect(refused[0]).toContain("passed on often enough")
    expect(t.prompts("Noor")).toEqual([])
  })

  it("limits how often a turn may ask", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, ...Array<string>(14).fill("Senna"))
    t.scripts.Senna = () => answer("yes")
    await t.talk("Mabel")
    expect(t.results.filter((result) => result === "yes")).toHaveLength(12)
    expect(t.results.at(-1)).toContain("enough messages")
  })

  it("lends its place to the pea it waits for, and to nobody else", async () => {
    const t = await setup(["Mabel", "Senna", "Otis"])
    const gate = Promise.withResolvers<undefined>()
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* () {
      await gate.promise
      yield* say("ok")
    }
    await t.send(t.id("Mabel"), "go")
    await t.until(() => t.prompts("Senna").length === 1)
    await t.send(t.id("Otis"), "hi")
    await Bun.sleep(30)
    expect(t.prompts("Otis")).toEqual([])
    gate.resolve(undefined)
    await t.idle(t.id("Otis"))
    expect(t.prompts("Otis")).toHaveLength(1)
  })

  it("queues behind what the other pea is doing", async () => {
    const t = await setup(["Mabel", "Senna"], {
      EDAMAME_MAX_CONCURRENT_TURNS: "2",
    })
    const gate = Promise.withResolvers<undefined>()
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      if (!request.prompt.includes("<pea_message")) {
        await gate.promise
      }
      yield* say("ok")
    }
    await t.send(t.id("Senna"), "long job")
    await t.until(() => t.prompts("Senna").length === 1)
    const talk = t.talk("Mabel")
    await t.until(() => t.prompts("Mabel").length === 1)
    await Bun.sleep(30)
    expect(t.prompts("Senna")).toHaveLength(1)
    gate.resolve(undefined)
    await talk
    expect(t.results).toEqual(["ok"])
    await t.idle(t.id("Senna"))
    expect(await t.thread("Senna")).toEqual([
      "user: long job",
      "pea: ok",
      "[communicated with Mabel: ok]",
    ])
  })

  it("answers a text sent meanwhile in a turn of its own", async () => {
    const t = await setup(["Mabel", "Senna"])
    const handed: (string | null)[] = []
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      if (request.prompt.includes("<pea_message")) {
        await t.send(t.id("Senna"), "and me?")
        handed.push(await request.incoming())
      }
      yield* say("ok")
    }
    await t.talk("Mabel")
    await t.idle(t.id("Senna"))
    expect(handed).toEqual([null])
    expect(t.prompts("Senna").at(-1)).toContain("and me?")
    expect((await t.thread("Senna")).at(-1)).toBe("pea: ok")
  })
})
