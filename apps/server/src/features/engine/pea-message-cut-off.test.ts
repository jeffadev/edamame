import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { say } from "../../test/fake-cli"
import { asks, setup, untilAborted, use } from "../../test/peas-talking"
import { createThreadRepository } from "../thread/repository"

describe("an exchange that is cut off", () => {
  async function stuck(env?: Record<string, string>) {
    const t = await setup(["Mabel", "Senna"], env)
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      yield* use(request, "memory_list", {})
      await untilAborted(request)
    }
    await t.send(t.id("Mabel"), "go")
    await t.until(() => t.prompts("Senna").length === 1)
    await Bun.sleep(20)
    return t
  }

  it("gives up after a while", async () => {
    const t = await stuck({ EDAMAME_PEA_ANSWER_SECONDS: "0.1" })
    await t.idle(t.id("Mabel"))
    await t.idle(t.id("Senna"))
    expect(t.results[0]).toStartWith("Senna took too long to answer.")
    expect((await t.thread("Mabel")).at(-1)).toBe("pea: done")
    expect((await t.thread("Senna"))[0]).toBe(
      "[communicated with Mabel: error]",
    )
  })

  it("gives up on a pea that stays busy, and takes the question back", async () => {
    const t = await setup(["Mabel", "Senna"], {
      EDAMAME_PEA_ANSWER_SECONDS: "0.1",
    })
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* (request) {
      await untilAborted(request)
      yield* say("never")
    }
    await t.send(t.id("Senna"), "long job")
    await t.until(() => t.prompts("Senna").length === 1)
    await t.talk("Mabel")
    expect(t.results[0]).toStartWith("Senna is still busy")
    await t.call("POST", API.peaStop(t.id("Senna")))
    expect(t.prompts("Senna")).toHaveLength(1)
  })

  it("stops the other pea with the one that asked", async () => {
    const t = await stuck()
    await t.call("POST", API.peaStop(t.id("Mabel")))
    await t.idle(t.id("Senna"))
    expect(await t.thread("Mabel")).toEqual([
      "user: go",
      "[tried to talk with Senna: error]",
    ])
    expect(t.fake.turns.at(-1)?.abort.signal.aborted).toBe(true)
  })

  it("tells the one that asked when the other is stopped", async () => {
    const t = await stuck()
    await t.call("POST", API.peaStop(t.id("Senna")))
    await t.idle(t.id("Mabel"))
    expect(t.results[0]).toStartWith("Senna was stopped before answering.")
    expect((await t.thread("Mabel")).at(-1)).toBe("pea: done")
  })

  it("survives either pea being composted", async () => {
    const one = await stuck()
    await one.call("DELETE", API.pea(one.id("Senna")))
    await one.idle(one.id("Mabel"))
    expect(one.results[0]).toStartWith("Senna was stopped")
    const two = await stuck()
    await two.call("DELETE", API.pea(two.id("Mabel")))
    await two.idle(two.id("Senna"))
    expect(await two.thread("Senna")).toContain(
      "[communicated with Mabel: error]",
    )
  })

  it("passes on why the other could not answer", async () => {
    const t = await setup(["Mabel", "Senna"])
    t.scripts.Mabel = asks(t, "Senna")
    t.scripts.Senna = async function* () {
      await Promise.resolve()
      yield* []
      throw new Error("the sky fell")
    }
    await t.talk("Mabel")
    await t.idle(t.id("Senna"))
    expect(t.results[0]).toContain("Senna could not answer.")
    expect(t.results[0]).toContain("the sky fell")
    expect(await t.thread("Senna")).toEqual([
      "[communicated with Mabel: error]",
    ])
  })

  it("does not hold up a shutdown, nor come back after it", async () => {
    const t = await stuck()
    await t.services.engine.shutDown()
    expect(await createThreadRepository(t.db).undelivered()).toEqual([])
    expect((await t.thread("Senna"))[0]).toBe(
      "[communicated with Mabel: error]",
    )
    const before = await t.thread("Senna")
    await t.services.engine.resume()
    expect(await t.thread("Senna")).toEqual(before)
    expect(t.prompts("Senna")).toHaveLength(1)
  })
})
