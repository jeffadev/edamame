import { describe, expect, it } from "bun:test"

import { describeSchedule, nextRun, scheduleProblem } from "./schedule"

const NEW_YORK = "America/New_York"
const NOW = Date.UTC(2026, 11, 30, 21, 12)
const MINUTE = 60_000

function cron(expression: string, timezone = NEW_YORK) {
  return { kind: "cron", cron: expression, timezone } as const
}

describe("nextRun", () => {
  it("evaluates cron in its timezone", () => {
    expect(nextRun(cron("0 8 * * 1-5"), NOW)).toBe(Date.UTC(2026, 11, 31, 13))
    expect(nextRun(cron("0 8 * * 1-5", "UTC"), NOW)).toBe(
      Date.UTC(2026, 11, 31, 8),
    )
  })

  it("keeps the local hour across a clock change", () => {
    const saturday = Date.UTC(2026, 2, 7, 14)
    expect(nextRun(cron("0 8 * * *"), saturday)).toBe(Date.UTC(2026, 2, 8, 12))
  })

  it("counts intervals from now, so missed slots do not pile up", () => {
    const schedule = { kind: "interval", everyMinutes: 30 } as const
    expect(nextRun(schedule, NOW)).toBe(NOW + 30 * MINUTE)
  })

  it("fires a one-off only once", () => {
    const schedule = { kind: "once", at: NOW } as const
    expect(nextRun(schedule, NOW - 1)).toBe(NOW)
    expect(nextRun(schedule, NOW)).toBeNull()
  })
})

describe("scheduleProblem", () => {
  it("accepts good schedules and explains bad ones", () => {
    expect(scheduleProblem(cron("*/5 * * * *"), NOW)).toBeNull()
    expect(scheduleProblem(cron("nope * * * *"), NOW)).toContain("not a valid")
    expect(scheduleProblem(cron("* * * * * *"), NOW)).toContain("five fields")
    expect(scheduleProblem(cron("0 0 30 2 *"), NOW)).toContain("never fires")
    expect(scheduleProblem(cron("0 0 * * *", "Mars/X"), NOW)).toContain(
      "timezone",
    )
    expect(scheduleProblem({ kind: "once", at: NOW - 1 }, NOW)).toContain(
      "passed",
    )
  })
})

describe("describeSchedule", () => {
  it.each([
    ["0 8 * * 1-5", "Every weekday at 8:00 AM"],
    ["30 21 * * *", "Every day at 9:30 PM"],
    ["0 9,17 * * 1,3", "Every Monday, Wednesday at 9:00 AM, 5:00 PM"],
    ["*/15 * * * *", "Every 15 minutes"],
    ["5 * * * *", "Every hour at :05"],
    ["0 0 1 * *", "Day 1 of every month at 12:00 AM"],
    ["0 8 * 2 *", 'On the schedule "0 8 * 2 *"'],
  ])("describes %s", (expression, text) => {
    expect(describeSchedule(cron(expression), NEW_YORK)).toBe(text)
  })

  it("names another timezone and describes the other kinds", () => {
    expect(describeSchedule(cron("0 8 * * *", "UTC"), NEW_YORK)).toBe(
      "Every day at 8:00 AM (UTC)",
    )
    expect(
      describeSchedule({ kind: "interval", everyMinutes: 120 }, NEW_YORK),
    ).toBe("Every 2 hours")
    expect(describeSchedule({ kind: "once", at: NOW }, NEW_YORK)).toBe(
      "Once, Wed 30 Dec 2026, 4:12 PM EST",
    )
  })
})
