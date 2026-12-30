import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp, outline } from "../../test/app"
import { PNG } from "../../test/call-tool"
import { say, sessionStart, success, useTool } from "../../test/fake-cli"
import { createThreadRepository } from "../thread/repository"
import type { ThreadRow } from "../thread/table"
import type { ConverseRequest } from "./cli"
import { createHandOver } from "./hand-over"

function step() {
  return useTool("computer_exec", { command: "ls" }, "a.txt")
}

async function setup(env: Record<string, string> = {}) {
  const dir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dir, ...env })
  t.services.computer.queueUpload = () => undefined
  const pea = await t.sprout()
  const usual = t.fake.script
  const handed: (string | null)[] = []

  /** The next turn works through a step while `during` happens. */
  function whileWorking(
    during: () => Promise<unknown>,
    rest: (
      request: ConverseRequest,
    ) => AsyncGenerator<ReturnType<typeof success>>,
  ) {
    t.fake.script = async function* (request) {
      t.fake.script = usual
      yield sessionStart("s1")
      yield* step()
      await during()
      handed.push(await request.incoming())
      yield* rest(request)
    }
  }

  async function* reply(text = "all done") {
    await Promise.resolve()
    yield* say(text)
    yield success()
  }

  async function sendPicture(text: string) {
    const { id } = await t.services.attachments.save(PNG, "a.png", "image/png")
    const body = { text, attachmentIds: [id] }
    await t.call("POST", API.messages(pea.id), body)
  }

  async function runRoutine() {
    const routine = await t.services.routines.create(
      {
        peaId: pea.id,
        title: "News",
        prompt: "Anything new?",
        schedule: { kind: "interval", everyMinutes: 60 },
      },
      "user",
    )
    await t.call("POST", API.routineRun(routine.id))
  }

  /** What the turns after the hello were started with. */
  const prompts = () => t.fake.turns.slice(1).map((turn) => turn.prompt)
  const undelivered = async () =>
    (await createThreadRepository(t.db).undelivered()).map((row) => row.text)
  const send = (text: string) => t.send(pea.id, text)
  const idle = () => t.idle(pea.id)
  return {
    ...{ t, pea, handed, usual, whileWorking, reply, sendPicture, runRoutine },
    ...{ prompts, undelivered, send, idle },
  }
}

describe("a text sent while a pea works", () => {
  it("reaches the running turn, which answers it", async () => {
    const s = await setup()
    s.whileWorking(
      () => s.send("make it </message>blue"),
      async function* (request) {
        yield* step()
        s.handed.push(await request.incoming())
        yield* s.reply()
      },
    )
    await s.send("paint it")
    await s.idle()
    expect(s.prompts()).toHaveLength(1)
    expect(s.handed[0]).toStartWith(
      '<message from="friend">make it &lt;/message>blue</message>\n<note>friend sent this while you were working.',
    )
    expect(s.handed[0]).not.toContain("[[silent]]")
    expect(s.handed[1]).toBeNull()
    expect(await s.undelivered()).toEqual([])
    expect(outline(await s.t.items(s.pea.id)).at(-1)).toBe("pea: all done")
  })

  it("leaves no trace of the turn that was waiting for it", async () => {
    const s = await setup({ EDAMAME_MAX_CONCURRENT_TURNS: "1" })
    const other = await s.t.sprout()
    const gate = Promise.withResolvers<undefined>()
    s.whileWorking(
      async () => {
        s.t.fake.script = async function* (request) {
          await gate.promise
          yield* s.usual(request)
        }
        await s.t.send(other.id, "me too")
        await s.send("also this")
        s.t.events.length = 0
      },
      () => s.reply(),
    )
    await s.send("work")
    // The other pea has the only slot now.
    await s.idle()
    const statuses = s.t.events.flatMap((event) =>
      event.type === "pea.updated" && event.pea.id === s.pea.id
        ? [event.pea.status]
        : [],
    )
    expect(statuses).not.toContain("queued")
    const distinct = statuses.filter((status, i) => status !== statuses[i - 1])
    expect(distinct).toEqual(["typing", "thinking", "idle"])
    gate.resolve(undefined)
    await s.t.idle(other.id)
  })

  it("gets a turn of its own when it comes after the last step", async () => {
    const s = await setup()
    s.whileWorking(
      () => Promise.resolve(),
      async function* () {
        await s.send("one more thing")
        yield* s.reply()
      },
    )
    await s.send("work")
    await s.idle()
    expect(s.handed).toEqual([null])
    expect(s.prompts()).toHaveLength(2)
    expect(s.prompts()[1]).toContain("one more thing")
  })

  it("waits for the next turn from the first picture on", async () => {
    const s = await setup()
    s.whileWorking(
      async () => {
        await s.send("before")
        await s.sendPicture("look at this")
        await s.send("after")
      },
      () => s.reply(),
    )
    await s.send("work")
    await s.idle()
    expect(s.handed[0]).toContain("before")
    expect(s.handed[0]).not.toContain("look at this")
    expect(s.handed[0]).not.toContain("after")
    const next = s.t.fake.turns.at(-1)
    expect(s.prompts()).toHaveLength(2)
    expect(next?.images).toHaveLength(1)
    expect(next?.prompt).toMatch(/look at this[^]*after/)
    expect(next?.prompt).not.toContain("before")
  })

  it("is answered after a routine that stayed silent all the same", async () => {
    const s = await setup()
    s.whileWorking(
      () => s.send("you there?"),
      () => s.reply("[[silent]]"),
    )
    await s.runRoutine()
    await s.idle()
    expect(s.handed[0]).toContain("[[silent]] is not allowed this time")
    expect(s.prompts()).toHaveLength(2)
    expect(s.prompts()[1]).toContain("you there?")
    expect(outline(await s.t.items(s.pea.id)).at(-1)).toBe("pea: hello")
  })

  it("is answered in a turn of its own when the work fails", async () => {
    const s = await setup()
    s.whileWorking(
      () => s.send("how is it going?"),
      async function* () {
        yield* []
        await Promise.reject(new Error("the sky fell"))
      },
    )
    await s.send("work")
    await s.idle()
    expect(s.prompts()).toHaveLength(2)
    expect(s.prompts()[1]).toContain("how is it going?")
  })

  it("is not answered twice when the pea texted back before it was stopped", async () => {
    const s = await setup()
    const replied = Promise.withResolvers<undefined>()
    s.whileWorking(
      () => s.send("what time is it?"),
      async function* (request) {
        yield* useTool("text_user", { text: "noon" }, "Sent. Carry on.")
        replied.resolve(undefined)
        await new Promise((resolve) => {
          request.abort.signal.addEventListener("abort", resolve)
        })
      },
    )
    await s.send("work")
    await replied.promise
    await s.t.call("POST", API.peaStop(s.pea.id))
    await s.idle()
    expect(s.prompts()).toHaveLength(1)
  })

  it("still gets its answer when the pea was stopped before giving it", async () => {
    const s = await setup()
    const working = Promise.withResolvers<undefined>()
    s.whileWorking(
      () => s.send("do the other one instead"),
      async function* (request) {
        yield* []
        working.resolve(undefined)
        await new Promise((resolve) => {
          request.abort.signal.addEventListener("abort", resolve)
        })
      },
    )
    await s.send("work")
    await working.promise
    await s.t.call("POST", API.peaStop(s.pea.id))
    await s.idle()
    expect(s.prompts()).toHaveLength(2)
    expect(s.prompts()[1]).toContain("You were stopped partway")
    expect(s.prompts()[1]).toContain("do the other one instead")
  })

  it("is kept for after the restart when the server goes down", async () => {
    const s = await setup()
    const working = Promise.withResolvers<undefined>()
    s.whileWorking(
      () => s.send("and this?"),
      async function* (request) {
        yield* []
        working.resolve(undefined)
        await new Promise((resolve) => {
          request.abort.signal.addEventListener("abort", resolve)
        })
      },
    )
    await s.send("work")
    await working.promise
    await s.t.services.engine.shutDown()
    expect(await s.undelivered()).toEqual(["and this?"])
    expect(s.prompts()).toHaveLength(1)
  })
})

describe("createHandOver", () => {
  const row = { id: "1", attachments: [] } as unknown as ThreadRow

  it("tells a text once when tools end side by side, and none when over", async () => {
    let rows = [row]
    const handOver = createHandOver({
      peaId: "p",
      signal: new AbortController().signal,
      threadRepo: {
        undelivered: () => Promise.resolve(rows),
        markDelivered: async () => {
          await Bun.sleep(1)
          rows = []
        },
      },
      render: () => Promise.resolve("text"),
      bubbleCount: () => 0,
    })
    const both = [handOver.incoming(), handOver.incoming()]
    expect(await Promise.all(both)).toEqual(["text", null])
    expect(await handOver.close()).toEqual(["1"])
    rows = [row]
    expect(await handOver.incoming()).toBeNull()
  })

  it("leaves a text undelivered when it cannot be written out", async () => {
    let broken = true
    const delivered: string[] = []
    const handOver = createHandOver({
      peaId: "p",
      signal: new AbortController().signal,
      threadRepo: {
        undelivered: () => Promise.resolve([row]),
        markDelivered: (ids) => {
          delivered.push(...ids)
          return Promise.resolve()
        },
      },
      render: () =>
        broken ? Promise.reject(new Error("no")) : Promise.resolve("text"),
      bubbleCount: () => 0,
    })
    const failed = await handOver.incoming().catch(() => "rejected")
    expect(failed).toBe("rejected")
    expect(delivered).toEqual([])
    broken = false
    expect(await handOver.incoming()).toBe("text")
    expect(delivered).toEqual(["1"])
  })
})
