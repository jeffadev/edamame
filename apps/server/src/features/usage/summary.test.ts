import { describe, expect, it } from "bun:test"

import { periodStart, summarizeUsage, type UsageBucket } from "./summary"

const NEW_YORK = "America/New_York"
const NOW = Date.UTC(2026, 11, 30, 21)

function bucket(overrides: Partial<UsageBucket>): UsageBucket {
  return {
    peaId: "a",
    model: "m",
    kind: "chat",
    bucketAt: NOW,
    requests: 1,
    inputTokens: 1,
    outputTokens: 2,
    cacheReadTokens: 3,
    cacheWriteTokens: 4,
    estCostUsd: 0.5,
    ...overrides,
  }
}

describe("usage summary", () => {
  it("starts periods at local midnight", () => {
    expect(periodStart("today", NOW, NEW_YORK)).toBe(Date.UTC(2026, 11, 30, 5))
    expect(periodStart("7d", NOW, NEW_YORK)).toBe(Date.UTC(2026, 11, 24, 5))
    expect(periodStart("all", NOW, NEW_YORK)).toBeNull()
  })

  it("groups, sorts and fills empty days", () => {
    const summary = summarizeUsage({
      period: "7d",
      peaId: null,
      now: NOW,
      timezone: NEW_YORK,
      // 03:00 UTC is still the day before in New York.
      buckets: [
        bucket({ bucketAt: Date.UTC(2026, 11, 29, 3) }),
        bucket({ peaId: "b", kind: "memory", outputTokens: 100, requests: 2 }),
      ],
      identities: new Map([["b", { name: "Otis", hue: 90 }]]),
    })
    expect(summary.totals).toMatchObject({ requests: 3, totalTokens: 118 })
    expect(summary.byPea.map((pea) => pea.name)).toEqual(["Otis", ""])
    expect(summary.byKind.map((kind) => kind.kind)).toEqual(["memory", "chat"])
    expect(summary.daily).toHaveLength(7)
    expect(summary.daily.map((day) => day.totals.requests)).toEqual([
      0, 0, 0, 0, 1, 0, 2,
    ])
    expect(summary.daily[4]?.date).toBe("2026-12-28")
  })
})
