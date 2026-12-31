import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import type { ThreadItem } from "@edamame/shared/thread"
import { describe, expect, it } from "bun:test"

import { createTestApp, outline } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dir })
  t.services.computer.screenAction = () =>
    Promise.resolve({ picture: PNG, note: "" })
  return { ...t, pea: await t.sprout() }
}

describe("screen tools", () => {
  it("shows the screenshot with the action that took it", async () => {
    const t = await setup()
    t.fake.script = (request) => callTool(request, "screen_look", {})
    await t.send(t.pea.id, "what is on the screen?")
    await t.idle(t.pea.id)
    const last = (await t.items(t.pea.id)).at(-1)
    if (last?.type !== "activity") {
      throw new Error("Expected an activity")
    }
    const { title, status, imageUrl } = last.activity
    expect({ title, status }).toEqual({
      title: "took a look at the screen",
      status: "ok",
    })
    const image = await t.call("GET", imageUrl ?? "")
    expect(image.headers.get("content-type")).toBe("image/png")
    expect(await image.bytes()).toEqual(new Uint8Array(PNG))
  })
})

describe("a dialog on the page", () => {
  it("is told in words, with no picture", async () => {
    const t = await setup()
    t.services.computer.screenAction = () =>
      Promise.resolve({ picture: null, note: "A small dialog is open" })
    t.fake.script = (request) => callTool(request, "screen_look", {})
    await t.send(t.pea.id, "what is on the screen?")
    await t.idle(t.pea.id)
    const last = (await t.items(t.pea.id)).at(-1)
    expect(last?.type === "activity" && last.activity).toMatchObject({
      status: "ok",
      imageUrl: null,
    })
  })
})

describe("ask_for_help", () => {
  it("leaves a note that counts as unread", async () => {
    const t = await setup()
    await t.call("POST", API.peaRead(t.pea.id))
    const reason = "I need you to sign in here"
    // Small models like to ask twice.
    t.fake.script = (request) =>
      callTool(request, "ask_for_help", { reason }, 2)
    await t.send(t.pea.id, "check my mail")
    await t.idle(t.pea.id)
    const items = await t.items(t.pea.id)
    expect(outline(items).slice(-2)).toEqual([
      "[asked for a hand: ok]",
      `(${reason})`,
    ])
    const note = items.at(-1)
    expect(note?.type === "message" && note.message.noteKind).toBe("needs_help")
    const pea = await t.read<Pea>(API.pea(t.pea.id))
    expect(pea.unreadCount).toBe(1)
    expect(pea.lastMessage?.text).toBe(reason)
  })
})

describe("handing the screen back", () => {
  it("marks the request done once and lets the pea carry on", async () => {
    const t = await setup()
    const usual = t.fake.script
    t.fake.script = (request) =>
      callTool(request, "ask_for_help", { reason: "A captcha" })
    await t.send(t.pea.id, "book it")
    await t.idle(t.pea.id)
    t.fake.script = usual
    const items = await t.items(t.pea.id)
    const [sent, note] = [items.at(-3), items.at(-1)]
    if (sent?.type !== "message" || note?.type !== "message") {
      throw new Error("Expected messages")
    }
    expect(note.message).toMatchObject({ helpDoneAt: null, login: null })

    t.events.length = 0
    const turns = t.fake.turns.length
    const path = API.helpDone(note.message.id)
    const [first, again] = await Promise.all([
      t.call("POST", path),
      t.call("POST", path),
    ])
    const item = (await first.json()) as ThreadItem
    expect(await again.json()).toEqual(item)
    expect(
      item.type === "message" && typeof item.message.helpDoneAt === "number",
    ).toBe(true)
    expect(t.events).toContainEqual({
      type: "thread.item.updated",
      peaId: t.pea.id,
      item,
    })
    await t.idle(t.pea.id)
    await t.call("POST", path)
    await t.idle(t.pea.id)
    expect(t.fake.turns).toHaveLength(turns + 1)
    expect(t.fake.turns.at(-1)?.prompt).toContain("handed it back")

    const wrong = await t.call("POST", API.helpDone(sent.message.id))
    expect(wrong.status).toBe(400)
    expect((await t.call("POST", API.helpDone("nope"))).status).toBe(404)
  })
})
