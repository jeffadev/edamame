import { describe, expect, it } from "bun:test"

import { clip, trimMiddle } from "./text"

describe("trimMiddle", () => {
  it("leaves short text alone", () => {
    expect(trimMiddle("hello", 5)).toBe("hello")
  })

  it("keeps the head and the tail and says how much is missing", () => {
    const text = `START${"x".repeat(1000)}END`
    const trimmed = trimMiddle(text, 100)
    expect(trimmed.startsWith("START")).toBe(true)
    expect(trimmed.endsWith("END")).toBe(true)
    expect(trimmed).toContain("[… 908 characters left out …]")
  })
})

describe("clip", () => {
  it("cuts to the limit including the ellipsis", () => {
    expect(clip("abcdef", 4)).toBe("abc…")
    expect(clip("abcd", 4)).toBe("abcd")
  })
})
