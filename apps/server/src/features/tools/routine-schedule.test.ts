import { describe, expect, it } from "bun:test"

import { readSchedule } from "./routine-schedule"

const NEW_YORK = "America/New_York"
const NOW = Date.UTC(2026, 11, 30, 21)

describe("readSchedule", () => {
  it("reads each kind of schedule", () => {
    expect(readSchedule({ cron: "0 8 * * *" }, NEW_YORK, NOW)).toEqual({
      kind: "cron",
      cron: "0 8 * * *",
      timezone: NEW_YORK,
    })
    expect(readSchedule({ in_minutes: 10 }, NEW_YORK, NOW)).toEqual({
      kind: "once",
      at: NOW + 600_000,
    })
    expect(readSchedule({}, NEW_YORK, NOW)).toBeNull()
  })

  it("reads local times in the user's timezone", () => {
    expect(readSchedule({ at: "2027-01-05T09:30" }, NEW_YORK, NOW)).toEqual({
      kind: "once",
      at: Date.UTC(2027, 0, 5, 14, 30),
    })
  })

  it("refuses the past, nonsense and two schedules at once", () => {
    const read = (fields: Parameters<typeof readSchedule>[0]) => () =>
      readSchedule(fields, NEW_YORK, NOW)
    expect(read({ at: "2020-01-05T09:30" })).toThrow("passed")
    expect(read({ at: "tomorrow-ish" })).toThrow("not a date")
    expect(read({ cron: "* * * * *", in_minutes: 1 })).toThrow("only one")
  })
})
