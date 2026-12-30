import type { RoutineSchedule } from "@edamame/shared/routines"
import { describe, expect, it } from "vitest"

import {
  defaultScheduleForm,
  toSchedule,
  toScheduleForm,
} from "./schedule-form"

const NOW = new Date(2026, 11, 30, 12, 0).getTime()
const timezone = "Europe/London"

function roundTrip(schedule: RoutineSchedule) {
  return toSchedule(toScheduleForm(schedule, NOW), timezone)
}

describe("schedule form", () => {
  it.each<RoutineSchedule>([
    { kind: "cron", cron: "0 8 * * *", timezone },
    { kind: "cron", cron: "30 17 * * 1-5", timezone },
    { kind: "cron", cron: "5 9 * * 0", timezone },
    { kind: "cron", cron: "*/10 8-18 * 1,6 *", timezone },
    { kind: "interval", everyMinutes: 45 },
    { kind: "once", at: NOW },
  ])("opens and saves without changing it: %j", (schedule) => {
    expect(roundTrip(schedule)).toEqual(schedule)
  })

  it("recognises friendly repeats behind cron", () => {
    const form = toScheduleForm(
      { kind: "cron", cron: "0 8 * * 1-5", timezone },
      NOW,
    )
    expect(form).toMatchObject({ repeat: "weekdays", time: "08:00" })
  })

  it("won't save half a schedule", () => {
    const form = defaultScheduleForm(NOW)
    expect(toSchedule({ ...form, time: "" }, timezone)).toBeNull()
    expect(
      toSchedule({ ...form, repeat: "once", onceAt: "" }, timezone),
    ).toBeNull()
    expect(
      toSchedule({ ...form, repeat: "interval", everyMinutes: 1 }, timezone),
    ).toBeNull()
  })
})
