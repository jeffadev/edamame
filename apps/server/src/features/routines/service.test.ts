import { API } from "@edamame/shared/routes"
import type { Routine } from "@edamame/shared/routines"
import { describe, expect, it } from "bun:test"

import { createTestApp, outline } from "../../test/app"
import { say, sessionStart, success } from "../../test/fake-cli"

describe("routines", () => {
  it("runs now, and stays quiet when the pea says [[silent]]", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    t.fake.script = async function* () {
      await Promise.resolve()
      yield sessionStart("s1")
      yield* say("[[si", "lent]]")
      yield success()
    }
    const created = await t.call("POST", API.routines, {
      peaId: pea.id,
      title: "News",
      prompt: "Anything new?",
      schedule: { kind: "interval", everyMinutes: 60 },
    })
    expect(created.status).toBe(201)
    const routine = (await created.json()) as Routine
    expect(routine.scheduleText).toBe("Every hour")

    await t.call("POST", API.routineRun(routine.id))
    await t.idle(pea.id)
    const [after] = await t.read<Routine[]>(API.routines)
    expect(after).toMatchObject({ lastStatus: "silent", runCount: 1 })
    expect(after?.nextRunAt).toBe(routine.nextRunAt)
    expect(outline(await t.items(pea.id))).toEqual([
      "pea: hello",
      "(Routine · News)",
    ])
  })

  it("rejects schedules that cannot work", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const response = await t.call("POST", API.routines, {
      peaId: pea.id,
      title: "x",
      prompt: "x",
      schedule: { kind: "cron", cron: "61 * * * *", timezone: "UTC" },
    })
    expect(response.status).toBe(400)
  })
})
