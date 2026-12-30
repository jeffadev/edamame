import type { Memory } from "@edamame/shared/memories"
import { describe, expect, it } from "bun:test"

import { matchMemories, normalizeFact } from "./match"

function memory(text: string): Memory {
  return {
    id: text,
    peaId: "p",
    text,
    kind: "fact",
    pinned: false,
    source: "pea",
    createdAt: 0,
    updatedAt: 0,
  }
}

describe("matchMemories", () => {
  it("ranks by shared words and ignores the rest", () => {
    const all = [
      memory("Likes jazz"),
      memory("His sister Ana plays jazz piano"),
      memory("Allergic to peanuts"),
    ]
    const found = matchMemories(all, "does his sister play piano?", 5)
    expect(found.map((m) => m.text)).toEqual([
      "His sister Ana plays jazz piano",
    ])
  })
})

describe("normalizeFact", () => {
  it("ignores case and punctuation", () => {
    expect(normalizeFact("Likes Jazz!")).toBe(normalizeFact("likes  jazz"))
  })
})
