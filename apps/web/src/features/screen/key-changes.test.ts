import { describe, expect, it } from "vitest"

import { keyChanges } from "./key-changes"

const BACKSPACE = 0xff08

describe("keyChanges", () => {
  it("types what was added", () => {
    expect(keyChanges("  ", "  hé")).toEqual([0x68, 0xe9])
  })

  it("rubs out what was removed", () => {
    expect(keyChanges("  ", " ")).toEqual([BACKSPACE])
  })

  it("follows autocorrect", () => {
    expect(keyChanges("teh", "the")).toEqual([BACKSPACE, BACKSPACE, 0x68, 0x65])
  })

  it("knows return and characters beyond Latin", () => {
    expect(keyChanges("", "\n€")).toEqual([0xff0d, 0x010020ac])
  })
})
