import { describe, expect, it } from "bun:test"

import {
  addDays,
  formatGap,
  formatMoment,
  localDate,
  startOfDate,
} from "./time"

const HOUR = 3_600_000
const AT = Date.UTC(2026, 11, 30, 21, 12)

describe("time", () => {
  it("formats a moment in the user's timezone", () => {
    expect(formatMoment(AT, "America/New_York")).toBe(
      "Wed 30 Dec 2026, 4:12 PM EST",
    )
  })

  it("mentions only notable gaps", () => {
    expect(formatGap(HOUR)).toBeNull()
    expect(formatGap(5 * HOUR)).toBe("5 hours")
    expect(formatGap(72 * HOUR)).toBe("3 days")
  })

  it("finds local dates and when they start, across DST", () => {
    expect(localDate(AT, "Asia/Tokyo")).toBe("2026-12-31")
    expect(startOfDate("2026-12-30", "America/New_York")).toBe(
      Date.UTC(2026, 11, 30, 5),
    )
    // Clocks jump forward on 8 March 2026 in New York.
    expect(startOfDate("2026-03-08", "America/New_York")).toBe(
      Date.UTC(2026, 2, 8, 5),
    )
    expect(startOfDate("2026-03-09", "America/New_York")).toBe(
      Date.UTC(2026, 2, 9, 4),
    )
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
  })
})
