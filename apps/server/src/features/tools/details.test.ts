import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { SavedDetails } from "@edamame/shared/details"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"
import type { DetailsEntry } from "../computer/fill-details"

const HOME = {
  ...{ label: "", firstName: "Sam", lastName: "Quillfeather" },
  ...{ email: "sam.quill@example.com", phone: "07700 900123" },
  ...{ street: "12 Mill Lane", street2: "Flat 3b", postcode: "QX1 7ZZ" },
  ...{ city: "Leeds", region: "", country: "GB" },
}
const PRIVATE = /quill|12 Mill|Flat 3b|QX1|07700/i
const SHOP = "shop.example"

async function setup() {
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dataDir })
  const filled: DetailsEntry[] = []
  const typed: string[] = []
  const hidden: unknown[] = []
  const { computer } = t.services
  computer.screenAction = (_pea, _turnId, _action, hide) => {
    hidden.push(hide)
    return Promise.resolve({ picture: PNG, note: "" })
  }
  computer.focusedPage = () => Promise.resolve({ site: SHOP, field: "text" })
  computer.fillDetails = (_pea, _turnId, entry) => {
    filled.push(entry)
    return Promise.resolve({ filled: ["street"], left: ["Delivery date"] })
  }
  computer.typeLogin = (_pea, _turnId, { text }) => {
    typed.push(text)
    return Promise.resolve()
  }
  const pea = await t.sprout()

  async function use(name: string, input: Record<string, unknown> = {}) {
    t.fake.script = (request) => callTool(request, name, input)
    await t.send(pea.id, "go on")
    await t.idle(pea.id)
    const last = (await t.items(pea.id)).findLast(
      (item) => item.type === "activity",
    )
    return last?.type === "activity" ? (last.activity.outputPreview ?? "") : ""
  }

  async function add(input: object = HOME) {
    const response = await t.call("POST", API.details, input)
    return { response, saved: (await response.clone().json()) as SavedDetails }
  }

  return { ...t, pea, filled, typed, hidden, use, add }
}

describe("saved details", () => {
  it("can be added, changed and deleted, and are sealed", async () => {
    const t = await setup()
    const { response, saved } = await t.add()
    expect(response.status).toBe(201)
    expect(saved).toMatchObject({ ...HOME, label: "Home" })
    const path = API.detailsItem(saved.id)
    const change = { ...HOME, label: "Home", street: "3 New Road" }
    expect((await t.call("PUT", path, change)).status).toBe(200)
    expect(await t.read<SavedDetails[]>(API.details)).toMatchObject([change])
    expect((await t.call("DELETE", path)).status).toBe(204)
    expect((await t.call("DELETE", path)).status).toBe(404)
  })

  it("need a name and an email that can be right", async () => {
    const t = await setup()
    for (const patch of [{ firstName: " " }, { email: "sam" }]) {
      const { response } = await t.add({ ...HOME, ...patch })
      expect(response.status).toBe(400)
    }
  })
})

describe("fill_details", () => {
  it("fills them in without the pea or the thread learning them", async () => {
    const t = await setup()
    await t.add()
    const output = await t.use("fill_details")
    expect(t.filled).toMatchObject([
      { site: SHOP, details: { street: "12 Mill Lane" } },
    ])
    expect(output).toContain("Home (Leeds, United Kingdom)")
    expect(output).toContain("Delivery date")
    expect(await t.use("details_list")).toBe("Home (Leeds, United Kingdom)")
    const items = JSON.stringify(await t.items(t.pea.id))
    expect(items).not.toMatch(PRIVATE)
    expect(items).toContain("Filling in your Home details on shop.example")
    expect(JSON.stringify(t.hidden)).toContain("12 Mill Lane")
  })

  it("picks by name, and says which there are", async () => {
    const t = await setup()
    await t.add()
    await t.add({ ...HOME, label: "Work", city: "York" })
    await t.use("fill_details", { which: "work" })
    expect(t.filled.at(-1)?.details.city).toBe("York")
    const output = await t.use("fill_details", { which: "Cabin" })
    expect(output).toContain("Work (York, United Kingdom)")
    expect(t.filled).toHaveLength(1)
  })

  it("points to the settings when nothing is saved", async () => {
    const t = await setup()
    expect(await t.use("fill_details")).toContain("Settings, Keychain")
    expect(t.filled).toHaveLength(0)
  })
})

describe("details_type", () => {
  it("types one part, and never says it", async () => {
    const t = await setup()
    await t.add()
    const output = await t.use("details_type", { part: "postcode" })
    expect(t.typed).toEqual(["QX1 7ZZ"])
    expect(output).toContain("Typed the postcode")
    expect(output).not.toMatch(PRIVATE)
  })

  it("says so when a part was never given", async () => {
    const t = await setup()
    await t.add({ ...HOME, street2: "" })
    const output = await t.use("details_type", { part: "second line" })
    expect(output).toContain("no second line in Home")
    expect(t.typed).toHaveLength(0)
  })
})
