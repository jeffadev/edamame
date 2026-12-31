import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { SavedCard } from "@edamame/shared/cards"
import { API } from "@edamame/shared/routes"
import type { Message } from "@edamame/shared/thread"
import { describe, expect, it, spyOn } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"
import type { CardEntry } from "../computer/login-field"

const NUMBER = "4242424242424242"
const HOLDER = "Sam Quillfeather"
const CODE = "7391"
const CARD = {
  label: "",
  number: "4242 4242 4242 4242",
  holder: HOLDER,
  expMonth: 4,
  expYear: 2031,
  code: CODE,
  postcode: "QX1 7ZZ",
}
const ASK = { what: "Three packets of seeds", amount: "€23.90" }
const SHOP = "shop.example"

async function setup() {
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dataDir })
  const page = { site: SHOP, says: true }
  const typed: CardEntry[] = []
  const { computer } = t.services
  computer.screenAction = () => Promise.resolve({ picture: PNG, note: "" })
  computer.focusedPage = () =>
    Promise.resolve({ site: page.site, field: "frame" })
  computer.pageSays = () => Promise.resolve(page.says)
  computer.typeCard = (_pea, _turnId, entry) => {
    typed.push(entry)
    return Promise.resolve()
  }
  const pea = await t.sprout()
  const usual = t.fake.script

  async function use(name: string, input: Record<string, unknown>, by = pea) {
    t.fake.script = (request) => callTool(request, name, input)
    await t.send(by.id, "go on")
    await t.idle(by.id)
    t.fake.script = usual
    const last = (await t.items(by.id)).findLast(
      (item) => item.type === "activity",
    )
    return last?.type === "activity" ? (last.activity.outputPreview ?? "") : ""
  }

  async function requests(): Promise<Message[]> {
    return (await t.items(pea.id)).flatMap((item) =>
      item.type === "message" && item.message.noteKind === "needs_approval"
        ? [item.message]
        : [],
    )
  }

  async function ask(name: string, input: Record<string, unknown>) {
    const before = (await requests()).length
    const output = await use(name, input)
    const all = await requests()
    if (all.length !== before + 1) {
      throw new Error(`Nobody was asked: ${output}`)
    }
    return all.at(-1)?.id ?? ""
  }

  async function add(input: object = CARD) {
    const response = await t.call("POST", API.cards, input)
    return { response, card: (await response.clone().json()) as SavedCard }
  }

  async function answer(id: string, input: object) {
    const response = await t.call("POST", API.approval(id), input)
    await t.idle(pea.id)
    return response
  }

  return { ...t, pea, page, typed, use, requests, ask, add, answer }
}

describe("saved cards", () => {
  it("are named after their brand and never give the number back", async () => {
    const t = await setup()
    const { response, card } = await t.add()
    expect(response.status).toBe(201)
    expect(card).toMatchObject({
      ...{ label: "Visa", brand: "Visa", last4: "4242" },
      ...{ expMonth: 4, expYear: 2031, asksFirst: true, sites: [] },
    })
    expect(await t.read<SavedCard[]>(API.cards)).toEqual([card])
    const path = API.card(card.id)
    expect((await t.call("DELETE", path)).status).toBe(204)
    expect((await t.call("DELETE", path)).status).toBe(404)
  })

  it("refuse a typo and an expired card, without repeating either", async () => {
    const t = await setup()
    const wrong = "4242424242424241"
    for (const input of [
      { ...CARD, number: wrong },
      { ...CARD, code: "73x" },
      { ...CARD, expYear: 2020 },
    ]) {
      const { response } = await t.add(input)
      expect(response.status).toBe(400)
      expect(await response.text()).not.toMatch(/4242|73x/)
    }
  })
})

describe("paying", () => {
  it("types nothing until the user allows it, on that site only", async () => {
    const t = await setup()
    const { card } = await t.add()
    expect(await t.use("card_type", { part: "number" })).toContain(
      "not allowed right now",
    )
    const id = await t.ask("ask_to_pay", ASK)
    expect((await t.requests())[0]).toMatchObject({
      text: ASK.what,
      approval: { kind: "purchase", status: "waiting", site: SHOP },
    })
    expect(await t.use("card_type", { part: "number" })).toContain(
      "not allowed right now",
    )
    expect(t.typed).toEqual([])

    const response = await t.answer(id, { allow: true, cardId: card.id })
    expect(await response.json()).toMatchObject({
      message: { approval: { status: "allowed", card: "Visa", always: false } },
    })
    expect(t.fake.turns.at(-1)?.prompt).toContain("allowed paying €23.90")
    for (const part of ["number", "expiry", "code", "name", "postcode"]) {
      await t.use("card_type", { part })
    }
    expect(t.typed).toEqual([
      { site: SHOP, part: "number", text: NUMBER },
      { site: SHOP, part: "expiry", month: 4, year: 2031 },
      { site: SHOP, part: "code", text: CODE },
      { site: SHOP, part: "name", text: HOLDER },
      { site: SHOP, part: "postcode", text: "QX1 7ZZ" },
    ])

    t.page.site = "evil.example"
    expect(await t.use("card_type", { part: "number" })).toContain(
      "Paying on evil.example is not allowed",
    )
    t.page.site = SHOP
    const other = await t.sprout()
    expect(await t.use("card_type", { part: "number" }, other)).toContain(
      "not allowed right now",
    )
    expect(t.typed).toHaveLength(5)
    expect((await t.answer(id, { allow: true })).status).toBe(409)
  })

  it("never shows the card to anyone", async () => {
    const t = await setup()
    const errors = spyOn(console, "error").mockImplementation(() => undefined)
    try {
      const { card, response } = await t.add()
      const id = await t.ask("ask_to_pay", ASK)
      await t.answer(id, { allow: true, cardId: card.id, always: true })
      for (const part of ["number", "code", "name"]) {
        await t.use("card_type", { part })
      }
      const seen = JSON.stringify([
        await response.text(),
        await t.items(t.pea.id),
        t.events,
        t.fake.turns.map(({ prompt, systemPrompt }) => [prompt, systemPrompt]),
        await t.read(API.cards),
        await t.db.run("select * from cards"),
        await t.db.run("select * from thread_items"),
        errors.mock.calls,
      ])
      expect(seen).toContain("entered the card number")
      expect(seen).not.toContain(NUMBER)
      // Not part of an id or a time, which can have any digits in them.
      expect(seen).not.toMatch(/(?<![\w-])7391(?![\w-])/)
      expect(seen).not.toContain(HOLDER)
      const told = JSON.stringify(
        t.fake.turns.map(({ prompt, systemPrompt }) => [prompt, systemPrompt]),
      )
      expect(told).not.toMatch(/(?<![\w-])4242(?![\w-])/)
    } finally {
      errors.mockRestore()
    }
  })

  it("wants the total as the page has it", async () => {
    const t = await setup()
    t.page.says = false
    expect(await t.use("ask_to_pay", ASK)).toContain("does not say €23.90")
    expect(await t.requests()).toEqual([])
  })

  it("does not ask again where it is always allowed, until taken back", async () => {
    const t = await setup()
    const { card } = await t.add()
    const id = await t.ask("ask_to_pay", ASK)
    await t.answer(id, { allow: true, cardId: card.id, always: true })
    const other = await t.sprout()
    expect(await t.use("ask_to_pay", ASK, other)).toContain("Go ahead")
    const notes = (await t.items(other.id)).flatMap((item) =>
      item.type === "message" && item.message.noteKind === "info"
        ? [item.message.text]
        : [],
    )
    expect(notes).toContain(`Paying €23.90 on ${SHOP} with Visa`)
    const sites = { sites: [] }
    await t.call("PATCH", API.card(card.id), sites)
    expect(await t.use("card_type", { part: "number" }, other)).toContain(
      "not allowed right now",
    )
    await t.ask("ask_to_pay", ASK)
  })

  it("cannot be always allowed on a page many shops share", async () => {
    const t = await setup()
    const { card } = await t.add()
    t.page.site = "checkout.stripe.com"
    const id = await t.ask("ask_to_pay", ASK)
    await t.answer(id, { allow: true, cardId: card.id, always: true })
    expect((await t.read<SavedCard[]>(API.cards))[0]?.sites).toEqual([])
  })

  it("adds no site through the settings", async () => {
    const t = await setup()
    const { card } = await t.add()
    await t.call("PATCH", API.card(card.id), { sites: ["evil.example"] })
    expect((await t.read<SavedCard[]>(API.cards))[0]?.sites).toEqual([])
  })

  it("asks nowhere once the user turns that off", async () => {
    const t = await setup()
    const { card } = await t.add()
    await t.call("PATCH", API.card(card.id), { asksFirst: false })
    expect(await t.use("ask_to_pay", ASK)).toContain("Go ahead")
    expect(await t.requests()).toEqual([])
    await t.call("PATCH", API.card(card.id), { asksFirst: true })
    expect(await t.use("card_type", { part: "number" })).toContain(
      "not allowed right now",
    )
  })

  it("stops when the card is deleted or the user says no", async () => {
    const t = await setup()
    const { card } = await t.add()
    const first = await t.ask("ask_to_pay", ASK)
    await t.answer(first, { allow: false })
    expect(t.fake.turns.at(-1)?.prompt).toContain("chose not to pay")
    const second = await t.ask("ask_to_pay", ASK)
    expect((await t.answer(second, { allow: true })).status).toBe(400)
    await t.answer(second, { allow: true, cardId: card.id })
    await t.call("DELETE", API.card(card.id))
    expect(await t.use("card_type", { part: "number" })).toContain(
      "not allowed right now",
    )
    expect(t.typed).toEqual([])
  })
})

describe("ask_first", () => {
  it("passes the answer on", async () => {
    const t = await setup()
    const what = "Email the landlord that you are moving out"
    const yes = await t.ask("ask_first", { what })
    await t.answer(yes, { allow: true })
    expect(t.fake.turns.at(-1)?.prompt).toContain(`said yes to this: "${what}"`)
    const no = await t.ask("ask_first", { what })
    await t.answer(no, { allow: false })
    expect(t.fake.turns.at(-1)?.prompt).toContain("Do not do it")
    expect(
      (await t.requests()).map(({ approval }) => approval?.status),
    ).toEqual(["allowed", "denied"])
  })
})
