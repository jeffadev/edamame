import { API } from "@edamame/shared/routes"
import type { SearchHit } from "@edamame/shared/thread"
import { describe, expect, it } from "bun:test"

import { createTestApp, outline } from "../../test/app"
import {
  failure,
  say,
  sessionStart,
  success,
  useTool,
} from "../../test/fake-cli"
import { createThreadRepository } from "../thread/repository"

describe("engine", () => {
  it("serves the text so far while a bubble streams, then all of it", async () => {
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
    const [, sent, live] = await t.items(pea.id)
    expect(sent).toMatchObject({ message: { role: "user", text } })
    expect(live).toMatchObject({
      message: { status: "streaming", text: "half" },
    })
    half.resolve(undefined)
    await t.idle(pea.id)
    const updates = t.events.filter(
      (event) => event.type === "thread.item.updated",
    )
    expect(updates.at(-1)?.item).toMatchObject({
      message: { status: "complete", text: "half and half" },
    })
  })

  it("starts a second bubble at the marker and counts both as unread", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.call("POST", API.peaRead(pea.id))
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("one", "\n[[ne", "xt]]\ntw", "o")
      yield success()
    }
    t.events.length = 0
    await t.send(pea.id, "hi")
    const after = await t.idle(pea.id)
    expect(outline(await t.items(pea.id))).toEqual([
      "pea: hello",
      "user: hi",
      "pea: one",
      "pea: two",
    ])
    expect(after.unreadCount).toBe(2)
    expect(after.lastMessage).toMatchObject({ text: "two", role: "pea" })
    const deltas = t.events.filter((event) => event.type === "message.delta")
    expect(deltas.map((event) => event.delta)).toEqual(["one", "tw", "o"])
  })

  it("resumes the session, with the same frozen system prompt", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.send(pea.id, "again")
    await t.idle(pea.id)
    const [first, second] = t.fake.turns
    expect(first?.resume).toBeNull()
    expect(second?.resume).toBe(`session-${pea.id}`)
    expect(second?.systemPrompt).toBe(first?.systemPrompt)
    expect(second?.prompt).not.toContain("<recent_conversation>")
  })

  it("starts fresh segments once when the prompt rules change", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.services.settings.adoptPromptVersion(7)
    await t.send(pea.id, "one")
    await t.idle(pea.id)
    await t.services.settings.adoptPromptVersion(7)
    await t.send(pea.id, "two")
    await t.idle(pea.id)
    await t.services.settings.adoptPromptVersion(8)
    await t.send(pea.id, "three")
    await t.idle(pea.id)
    const resumed = t.fake.turns.slice(1).map((turn) => turn.resume !== null)
    expect(resumed).toEqual([false, true, false])
  })

  it("delivers messages sent during a turn together, as the next one", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const gate = Promise.withResolvers<undefined>()
    const usual = t.fake.script
    t.fake.script = async function* (request) {
      await gate.promise
      yield* usual(request)
    }
    await t.send(pea.id, "first")
    await Bun.sleep(20)
    await t.send(pea.id, "second")
    await t.send(pea.id, "third")
    gate.resolve(undefined)
    await t.idle(pea.id)
    const prompts = t.fake.turns.slice(1).map((turn) => turn.prompt)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain("second")
    expect(prompts[1]).toContain("third")
  })

  it("adds notes to the turn already waiting instead of queuing more", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const gate = Promise.withResolvers<undefined>()
    const usual = t.fake.script
    t.fake.script = async function* (request) {
      await gate.promise
      yield* usual(request)
    }
    await t.send(pea.id, "first")
    await Bun.sleep(20)
    t.services.engine.enqueueNote(pea.id, "one thing")
    t.services.engine.enqueueNote(pea.id, "another thing")
    await t.send(pea.id, "second")
    gate.resolve(undefined)
    await t.idle(pea.id)
    const prompts = t.fake.turns.slice(1).map((turn) => turn.prompt)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain("<note>one thing</note>")
    expect(prompts[1]).toContain("<note>another thing</note>")
    expect(prompts[1]).toContain("second")
  })

  it("replays the thread when the session cannot be resumed", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const usual = t.fake.script
    t.fake.script = async function* (request) {
      if (request.resume) {
        await Promise.resolve()
        yield failure("No conversation found with session ID")
        return
      }
      yield* usual(request)
    }
    await t.send(pea.id, "still there?")
    await t.idle(pea.id)
    const last = t.fake.turns.at(-1)
    expect(last?.resume).toBeNull()
    expect(last?.prompt).toContain("Mabel: hello")
    expect(last?.prompt.match(/still there\?/g)).toHaveLength(1)
    expect(outline(await t.items(pea.id))).toEqual([
      "pea: hello",
      "user: still there?",
      "pea: hello",
    ])
  })

  it("keeps what was said when stopped", async () => {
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
    expect(outline(await t.items(pea.id)).at(-1)).toBe(
      "pea: counting: 1 2 3 <stopped>",
    )
    expect(signal?.aborted).toBe(true)
  })

  it("shows tool calls as activities and says what it is doing", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("on it")
      yield* useTool("computer_exec", { command: "ls" }, "a.txt")
      yield* say("done")
      yield success()
    }
    t.events.length = 0
    await t.send(pea.id, "list")
    await t.idle(pea.id)
    const items = await t.items(pea.id)
    expect(outline(items).slice(-3)).toEqual([
      "pea: on it",
      "[ran `ls`: ok]",
      "pea: done",
    ])
    const activity = items.find((item) => item.type === "activity")?.activity
    expect(activity?.outputPreview).toBe("a.txt")
    const statuses = t.events.flatMap((event) =>
      event.type === "pea.updated" ? [event.pea.status] : [],
    )
    const distinct = statuses.filter((s, index) => s !== statuses[index - 1])
    expect(distinct).toEqual([
      "idle",
      "thinking",
      "typing",
      "thinking",
      "using_computer",
      "thinking",
      "typing",
      "thinking",
      "idle",
    ])
  })

  it("answers after a restart when it was shut down before replying", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* (request) {
      yield sessionStart("s1")
      await new Promise((resolve) => {
        request.abort.signal.addEventListener("abort", resolve)
      })
    }
    await t.send(pea.id, "anyone?")
    await Bun.sleep(30)
    await t.services.engine.shutDown()
    const waiting = await createThreadRepository(t.db).undelivered()
    expect(waiting.map((message) => message.text)).toEqual(["anyone?"])
  })

  it("explains a failed turn in the thread and goes idle", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield failure("the sky fell")
    }
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    expect(outline(await t.items(pea.id)).at(-1)).toContain("the sky fell")
  })

  it("says nothing of a CLI that breaks off right away", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield* []
      throw new Error("Refusing to run with tools Bash")
    }
    await t.send(pea.id, "hi")
    await t.idle(pea.id)
    const thread = outline(await t.items(pea.id)).join("\n")
    expect(thread).toContain("Refusing to run")
  })

  it("rolls over past the limit and carries on with a summary", async () => {
    const t = await createTestApp({ EDAMAME_ROTATE_AT_TOKENS: "1000" })
    const pea = await t.sprout()
    const usual = t.fake.script
    t.fake.script = async function* (request) {
      request.onContextTokens(5000)
      yield* usual(request)
    }
    t.fake.answer = JSON.stringify({
      summary: "We met. Sam likes 41.",
      memories: [{ text: "Favourite number is 41", kind: "preference" }],
    })
    await t.send(pea.id, "41 is my favourite number")
    await t.idle(pea.id)
    await t.send(pea.id, "what is it plus one?")
    await t.idle(pea.id)
    const next = t.fake.turns.at(-1)
    expect(next?.resume).toBeNull()
    expect(next?.systemPrompt).toContain("Sam likes 41")
    expect(next?.systemPrompt).toContain("Favourite number is 41")
    expect(next?.prompt).toContain("41 is my favourite number")
  })

  it("finds messages by text", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    await t.send(pea.id, "The Lisbon flights are booked")
    await t.idle(pea.id)
    const hits = await t.read<SearchHit[]>(`${API.search}?q=lisbon%20fli`)
    expect(hits).toHaveLength(1)
    expect(hits[0]?.snippet).toContain("<mark>Lisbon</mark>")
    expect(await t.read<SearchHit[]>(`${API.search}?q=%22*`)).toEqual([])
  })
})
