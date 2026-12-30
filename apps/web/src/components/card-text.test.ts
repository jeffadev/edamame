import { cardBrand, isCardExpired, isCardNumber } from "@edamame/shared/cards"
import { describe, expect, it } from "vitest"

import { parseExpiry, spacedExpiry, spacedNumber } from "./card-text"

describe("card text", () => {
  it("groups a number the way the card does", () => {
    expect(spacedNumber("4242424242424242")).toBe("4242 4242 4242 4242")
    expect(spacedNumber("378282246310005")).toBe("3782 822463 10005")
  })

  it("puts the slash in, and lets it be erased", () => {
    expect(spacedExpiry("12")).toBe("12/")
    expect(spacedExpiry("12", "12/")).toBe("12")
    expect(spacedExpiry("12/2028")).toBe("12/28")
    expect(parseExpiry("12/28")).toEqual({ expMonth: 12, expYear: 2028 })
    expect(parseExpiry("13/28")).toBeNull()
  })

  it("knows a typo, a brand and an old card", () => {
    expect(isCardNumber("4242 4242 4242 4242")).toBe(true)
    expect(isCardNumber("4242 4242 4242 4241")).toBe(false)
    expect(cardBrand("5555 5555")).toBe("Mastercard")
    const may = { expMonth: 5, expYear: 2026 }
    expect(isCardExpired(may, new Date(2026, 4, 31).getTime())).toBe(false)
    expect(isCardExpired(may, new Date(2026, 5, 1).getTime())).toBe(true)
  })
})
