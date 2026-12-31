import type { ComputerStatus } from "@edamame/shared/computer"
import type { ServerEvent } from "@edamame/shared/events"
import type { Routine } from "@edamame/shared/routines"
import { describe, expect, it } from "vitest"

import { createMockApi } from "@/lib/mock/mock-api"
import {
  activity,
  message,
  NOON,
  pea,
  PEA_ID,
  updateStatus,
} from "@/test/fixtures"

import { applyBootstrap, applyEvent } from "./apply-event"
import { EMPTY_THREAD, INITIAL_LIVE_STATE, type LiveState } from "./state"

const OPEN: LiveState = {
  ...INITIAL_LIVE_STATE,
  peas: { [PEA_ID]: pea() },
  threads: { [PEA_ID]: { ...EMPTY_THREAD, loaded: true } },
}

function play(state: LiveState, ...events: ServerEvent[]) {
  return events.reduce(applyEvent, state)
}

function item(next: ReturnType<typeof message | typeof activity>): ServerEvent {
  return { type: "thread.item", peaId: PEA_ID, item: next }
}

function updated(
  next: ReturnType<typeof message | typeof activity>,
): ServerEvent {
  return { type: "thread.item.updated", peaId: PEA_ID, item: next }
}

function delta(messageId: string, text: string): ServerEvent {
  return { type: "message.delta", peaId: PEA_ID, messageId, delta: text }
}

function itemsOf(state: LiveState) {
  return state.threads[PEA_ID]?.items ?? []
}

function textOf(state: LiveState, id: string) {
  const found = itemsOf(state).find(
    (other) => other.type === "message" && other.message.id === id,
  )
  return found?.type === "message" ? found.message.text : undefined
}

const STREAMING = message(1, { text: "", status: "streaming" })

describe("streaming a message", () => {
  it("appends deltas, then takes the finished text", () => {
    const typing = play(
      OPEN,
      item(STREAMING),
      delta("m1", "hel"),
      delta("m1", "lo"),
    )
    expect(textOf(typing, "m1")).toBe("hello")
    const done = play(typing, updated(message(1, { text: "hello!" })))
    expect(textOf(done, "m1")).toBe("hello!")
    expect(itemsOf(done)).toHaveLength(1)
  })

  it("keeps deltas that arrive before their message", () => {
    const state = play(
      OPEN,
      delta("m1", "he"),
      delta("m1", "llo"),
      item(STREAMING),
      delta("m1", " you"),
    )
    expect(textOf(state, "m1")).toBe("hello you")
    expect(state.threads[PEA_ID]?.pendingDeltas).toEqual({})
  })

  it("ignores deltas once a message is finished or stopped", () => {
    const state = play(
      OPEN,
      item(message(1, { text: "done", status: "stopped" })),
      delta("m1", " extra"),
    )
    expect(textOf(state, "m1")).toBe("done")
  })

  it("never goes from finished back to streaming", () => {
    const state = play(
      OPEN,
      updated(message(1, { text: "all of it" })),
      item(STREAMING),
    )
    expect(textOf(state, "m1")).toBe("all of it")
  })

  it("keeps typed text when an update carries an older snapshot", () => {
    const state = play(
      OPEN,
      item(STREAMING),
      delta("m1", "hello there"),
      updated(message(1, { text: "hello", status: "streaming" })),
    )
    expect(textOf(state, "m1")).toBe("hello there")
  })

  it("only touches the message that changed", () => {
    const before = play(
      OPEN,
      item(message(1)),
      item(message(2, { status: "streaming" })),
    )
    const after = play(before, delta("m2", "x"))
    expect(itemsOf(after)[0]).toBe(itemsOf(before)[0])
  })
})

describe("ordering", () => {
  it("sorts items by seq however they arrive, without duplicates", () => {
    const state = play(
      OPEN,
      item(message(3)),
      item(activity(1)),
      item(message(2)),
      item(message(3)),
    )
    expect(itemsOf(state).map((other) => other.seq)).toEqual([1, 2, 3])
  })

  it("ends an activity, and keeps it ended", () => {
    const running = activity(1, { status: "running", endedAt: null })
    const state = play(OPEN, item(running), updated(activity(1)), item(running))
    const [only] = itemsOf(state)
    expect(only?.type === "activity" && only.activity.status).toBe("ok")
  })

  it("ignores threads that were never opened", () => {
    const state = { ...OPEN, threads: {} }
    expect(play(state, item(message(1)), delta("m1", "x"))).toBe(state)
  })
})

describe("peas", () => {
  it("adds, updates and removes a pea with everything it owned", () => {
    const added = play(INITIAL_LIVE_STATE, { type: "pea.created", pea: pea() })
    const typing = play(added, {
      type: "pea.updated",
      pea: pea({ status: "typing" }),
    })
    expect(typing.peas[PEA_ID]?.status).toBe("typing")
    const gone = play(OPEN, { type: "pea.deleted", peaId: PEA_ID })
    expect(gone.peas).toEqual({})
    expect(gone.threads).toEqual({})
  })
})

const ROUTINE: Routine = {
  id: "r1",
  peaId: PEA_ID,
  title: "Hello",
  prompt: "Say hello",
  schedule: { kind: "interval", everyMinutes: 60 },
  scheduleText: "Every hour",
  enabled: true,
  createdBy: "user",
  lastRunAt: null,
  lastStatus: null,
  nextRunAt: null,
  runCount: 0,
  createdAt: NOON,
}

describe("routines", () => {
  const loaded = { ...OPEN, routines: { [PEA_ID]: [] } }

  it("adds, replaces and deletes", () => {
    const state = play(
      loaded,
      { type: "routine.updated", routine: ROUTINE },
      { type: "routine.updated", routine: { ...ROUTINE, title: "Hi" } },
    )
    expect(state.routines[PEA_ID]?.map((routine) => routine.title)).toEqual([
      "Hi",
    ])
    const gone = play(state, {
      type: "routine.deleted",
      routineId: "r1",
      peaId: PEA_ID,
    })
    expect(gone.routines[PEA_ID]).toEqual([])
  })

  it("stays unloaded until asked for, so a partial list never shows", () => {
    const state = play(OPEN, { type: "routine.updated", routine: ROUTINE })
    expect(state.routines[PEA_ID]).toBeUndefined()
  })
})

describe("the computer", () => {
  it("takes the newest status whole", () => {
    const computer: ComputerStatus = {
      state: "building",
      detail: "step 3 of 9",
      runtime: null,
      image: null,
      startedAt: null,
      memoryBytes: null,
      memoryLimitBytes: null,
      cpuPercent: null,
      screen: null,
      screenUserPeaIds: [],
      screenUserPeaId: null,
    }
    const state = play(OPEN, { type: "computer.status", computer })
    expect(state.computer).toEqual(computer)
  })
})

describe("updates", () => {
  it("come with the bootstrap, and a server that sends none has none", async () => {
    const bootstrap = await createMockApi().bootstrap()
    const update = updateStatus()
    const told = applyBootstrap(OPEN, { ...bootstrap, update })
    expect(told.update).toEqual(update)
    const { update: _none, ...older } = bootstrap
    expect(applyBootstrap(told, older).update).toBeNull()
  })

  it("takes the newest status whole", () => {
    const installing = updateStatus({ state: "installing" })
    const state = play(
      { ...OPEN, update: updateStatus() },
      { type: "update.status", update: installing },
    )
    expect(state.update).toEqual(installing)
    const done = updateStatus({ current: "0.2.0", latest: null })
    expect(play(state, { type: "update.status", update: done }).update).toEqual(
      done,
    )
  })
})

describe("events that aren't state", () => {
  it.each<ServerEvent>([
    { type: "hello", serverTime: NOON },
    { type: "memory.changed", peaId: PEA_ID },
    { type: "usage.changed", peaId: PEA_ID },
  ])("$type changes nothing", (event) => {
    expect(applyEvent(OPEN, event)).toBe(OPEN)
  })
})
