import type { ThreadItem } from "@edamame/shared/thread"
import { describe, expect, it } from "bun:test"

import { renderTranscript, selectReplay } from "./transcript"

const AT = Date.UTC(2026, 0, 1, 12)
const NAMES = { pea: "Mabel", user: "Sam", timezone: "UTC" }

function message(seq: number, text = "hi", role: "user" | "pea" = "user") {
  return {
    type: "message",
    seq,
    message: {
      id: String(seq),
      peaId: "p",
      role,
      text,
      attachments: [],
      reactions: [],
      status: "complete",
      noteKind: null,
      turnId: null,
      helpDoneAt: null,
      login: null,
      approval: null,
      finds: null,
      createdAt: AT,
    },
  } satisfies ThreadItem
}

function thread(count: number) {
  return Array.from({ length: count }, (_, index) => message(index + 1))
}

describe("selectReplay", () => {
  it("replays the last 40 messages when all is summarised", () => {
    const replay = selectReplay(thread(100), 100)
    expect(replay).toHaveLength(40)
    expect(replay.at(-1)?.seq).toBe(100)
  })

  it("goes further back for messages no summary covers", () => {
    expect(selectReplay(thread(100), 20)[0]?.seq).toBe(21)
  })

  it("stays within the size budget, keeping the newest", () => {
    const replay = selectReplay(thread(100), 0, 20)
    expect(replay.map((item) => item.seq).at(0)).toBe(91)
    expect(replay).toHaveLength(10)
  })
})

describe("renderTranscript", () => {
  it("keeps the numbers of what was shown to choose from", () => {
    const shown = message(1, "", "pea")
    const find = { url: "https://a.example", note: null, imageUrl: null }
    const finds = [
      { ...find, title: "Joggers", price: "£20" },
      { ...find, title: "Cords", price: null },
    ]
    const item = { ...shown, message: { ...shown.message, finds } }
    expect(renderTranscript([item], NAMES)).toContain(
      "1. Joggers, £20, https://a.example\n2. Cords, https://a.example",
    )
  })

  it("names the speakers and stamps each minute once", () => {
    const text = renderTranscript(
      [message(1, "hello"), message(2, "hey you", "pea")],
      NAMES,
    )
    expect(text).toBe(
      "[Thu 1 Jan 2026, 12:00 PM UTC]\nSam: hello\nMabel: hey you",
    )
  })
})
