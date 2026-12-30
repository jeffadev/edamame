import { describe, expect, it } from "bun:test"

import { splitMessages } from "./bubble-splitter"

const CODE = "look:\n```ts\nconst a = 1\n\nconst b = 2\n```"

describe("splitMessages", () => {
  it("makes a message of every paragraph", () => {
    expect(splitMessages("hey\n\nhow are\nyou?\n \n\nbye\n\n")).toEqual([
      "hey",
      "how are\nyou?",
      "bye",
    ])
    expect(splitMessages("just the one, with **bold** in it")).toEqual([
      "just the one, with **bold** in it",
    ])
  })

  it("never splits inside a fenced code block", () => {
    expect(splitMessages(`${CODE}\n\nneat, right?`)).toEqual([
      CODE,
      "neat, right?",
    ])
    const open = "~~~\none\n\n```\n\ntwo"
    expect(splitMessages(open)).toEqual([open])
  })

  it("keeps a list together, blank lines between its items or not", () => {
    const tight = "- one\n- two"
    const loose = "1. one\n\n   more of one\n\n2. two"
    expect(splitMessages(`pick:\n${tight}`)).toEqual([`pick:\n${tight}`])
    expect(splitMessages(`pick:\n\n${loose}\n\nwhich?`)).toEqual([
      "pick:",
      "1. one\n\n   more of one\n\n2. two",
      "which?",
    ])
  })

  it("ends a list at the paragraph after it", () => {
    expect(splitMessages("- one\n\nand then\n\n- two")).toEqual([
      "- one",
      "and then",
      "- two",
    ])
  })

  it("leaves no indent that would turn a message into code", () => {
    expect(splitMessages("hi 👋\r\n\r\n    - one\r\n      - two")).toEqual([
      "hi 👋",
      "- one\n  - two",
    ])
  })

  it("makes no message out of nothing", () => {
    expect(splitMessages("")).toEqual([])
    expect(splitMessages("\n\n  \n\t\n")).toEqual([])
  })
})
