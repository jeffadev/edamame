import { describe, expect, it } from "bun:test"

import { BubbleSplitter } from "./bubble-splitter"

function split(chunks: string[]) {
  const splitter = new BubbleSplitter()
  const bubbles: string[] = []
  let current: string | null = null
  const events = [...chunks.flatMap((c) => splitter.push(c)), ...splitter.end()]
  for (const event of events) {
    if (event.type === "open") {
      expect(current).toBeNull()
      current = ""
    } else if (event.type === "text") {
      expect(current).not.toBeNull()
      current = (current ?? "") + event.text
    } else {
      bubbles.push(current ?? "")
      current = null
    }
  }
  expect(current).toBeNull()
  return bubbles
}

const CODE = "look:\n```ts\nconst a = 1\n\nconst b = 2\n```"

describe("BubbleSplitter", () => {
  it("keeps a whole reply in one bubble, paragraphs and all", () => {
    expect(split(["hey\n\nhow are\nyou?\n \n\nbye\n\n"])).toEqual([
      "hey\n\nhow are\nyou?\n\n\nbye",
    ])
  })

  it("starts another bubble only at a marker line", () => {
    expect(split(["done, it's fixed\n[[next]]\nalso: lunch?"])).toEqual([
      "done, it's fixed",
      "also: lunch?",
    ])
    expect(split(["one\n\n  [[next]]  \n\ntwo\n[[next]]\n"])).toEqual([
      "one",
      "two",
    ])
  })

  it("leaves the marker alone inside a line or a code block", () => {
    expect(split(["type [[next]] to split"])).toEqual([
      "type [[next]] to split",
    ])
    const fenced = "```\n[[next]]\n```"
    expect(split([fenced])).toEqual([fenced])
  })

  it("lets through a line that only starts like the marker", () => {
    expect(split(["[[nope]] and\n[[ne"])).toEqual(["[[nope]] and\n[[ne"])
  })

  it("never splits inside a fenced code block", () => {
    expect(split([`${CODE}\n[[next]]\nneat, right?`])).toEqual([
      CODE,
      "neat, right?",
    ])
  })

  it("gives the same bubbles however the text is chunked", () => {
    const text = `hi 👋\r\n[[next]]\r\n${CODE}\n\n  - one\n  - two\n\n\n`
    const expected = ["hi 👋", `${CODE}\n\n  - one\n  - two`]
    expect(split([text])).toEqual(expected)
    expect(split(Array.from(text))).toEqual(expected)
  })

  it("makes no bubble out of nothing", () => {
    expect(split(["", "\n\n", "  \n", "[[next]]\n"])).toEqual([])
  })
})
