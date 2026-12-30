import { describe, expect, it } from "vitest"

import { plainText } from "./preview-text"
import { snippetParts } from "./snippet-parts"

describe("plainText", () => {
  it("drops markdown but keeps the words", () => {
    expect(
      plainText("one:\n\n- **bold** and `code`\n- [a link](https://x.y)"),
    ).toBe("one: bold and code a link")
    expect(plainText("run --dry-run on my_file")).toBe(
      "run --dry-run on my_file",
    )
  })
})

describe("snippetParts", () => {
  it("marks the hit and leaves any other HTML as plain text", () => {
    expect(snippetParts("a <b>x</b> <mark>hit</mark>!")).toEqual([
      { text: "a <b>x</b> ", isHit: false },
      { text: "hit", isHit: true },
      { text: "!", isHit: false },
    ])
  })
})
