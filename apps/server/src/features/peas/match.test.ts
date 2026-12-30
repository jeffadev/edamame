import { describe, expect, it } from "bun:test"

import { pickOtherPea } from "./match"

const MABEL = { id: "1", name: "Mabel", slug: "mabel" }
const INES = { id: "2", name: "Inês", slug: "ines" }
const TWIN = { id: "3", name: "Mabel", slug: "mabel-2" }
const OTIS = { id: "4", name: "Otis", slug: "otis" }
const ALL = [MABEL, INES, TWIN, OTIS]

function pick(wanted: string, all = ALL) {
  return pickOtherPea(all, OTIS.id, wanted)
}

describe("pickOtherPea", () => {
  it("is not fussy about how a name is written", () => {
    expect(pick("INÊS")).toBe(INES)
    expect(pick("Ines")).toBe(INES)
    expect(pick(" @inês ")).toBe(INES)
  })

  it("tells namesakes apart by folder", () => {
    expect(() => pick("Mabel")).toThrow("mabel, mabel-2")
    expect(pick("mabel-2")).toBe(TWIN)
    expect(pick("mabel")).toBe(MABEL)
  })

  it("explains what is wrong", () => {
    expect(() => pick("otis")).toThrow("That is you")
    expect(() => pick("Bo", [MABEL, OTIS])).toThrow("There is: Mabel.")
    expect(() => pick("Bo", [OTIS])).toThrow("no other peas")
  })
})
