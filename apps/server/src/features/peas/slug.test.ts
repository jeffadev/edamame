import { describe, expect, it } from "bun:test"

import { uniqueSlug } from "./slug"

describe("uniqueSlug", () => {
  it("makes safe, unique handles from any name", () => {
    expect(uniqueSlug("Zoë!", new Set())).toBe("zoe")
    expect(uniqueSlug("../../etc", new Set())).toBe("etc")
    expect(uniqueSlug("🫛", new Set())).toBe("pea")
    expect(uniqueSlug("Otis", new Set(["otis", "otis-2"]))).toBe("otis-3")
  })
})
