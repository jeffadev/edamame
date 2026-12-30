import { describe, expect, it } from "vitest"

import { pea, updateStatus } from "@/test/fixtures"

import { busyWarning, isUpdateShown } from "./update-text"

describe("isUpdateShown", () => {
  it("is for a newer release, and for one going in or just failed", () => {
    expect(isUpdateShown(null)).toBe(false)
    expect(isUpdateShown(updateStatus({ latest: null }))).toBe(false)
    expect(isUpdateShown(updateStatus())).toBe(true)
    expect(
      isUpdateShown(updateStatus({ latest: null, state: "installing" })),
    ).toBe(true)
    expect(isUpdateShown(updateStatus({ latest: null, state: "failed" }))).toBe(
      true,
    )
  })
})

describe("busyWarning", () => {
  const mabel = pea({ status: "using_computer" })
  const otis = pea({ id: "pea-2", name: "Otis", status: "typing" })

  it("says nothing while every pea is idle or only tidying", () => {
    expect(busyWarning([])).toBeNull()
    expect(busyWarning([pea(), pea({ status: "tidying" })])).toBeNull()
  })

  it("names the one pea that is busy", () => {
    expect(busyWarning([mabel, pea({ id: "pea-3", name: "Wren" })])).toBe(
      "Mabel is in the middle of something. Updating stops it.",
    )
  })

  it("counts them from two up", () => {
    expect(busyWarning([mabel, otis])).toBe(
      "2 peas are in the middle of something. Updating stops it.",
    )
  })
})
