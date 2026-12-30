import { describe, expect, it } from "bun:test"

import { needsRollover } from "./rollover"

describe("needsRollover", () => {
  it("rolls over once the context passes the limit", () => {
    const outcome = { contextTokens: 100_000, replayWasCut: false }
    expect(needsRollover(outcome, 100_000)).toBe(false)
    expect(needsRollover({ ...outcome, contextTokens: 100_001 }, 100_000)).toBe(
      true,
    )
  })

  it("rolls over when messages fell between replay and summaries", () => {
    expect(
      needsRollover({ contextTokens: 10, replayWasCut: true }, 100_000),
    ).toBe(true)
  })
})
