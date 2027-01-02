import { describe, expect, it } from "vitest"

import { message } from "@/test/fixtures"

import { settleOutbox } from "./outbox"
import { EMPTY_THREAD, type ThreadState } from "./state"
import {
  appendDelta,
  joinOverlapping,
  mergeLatestPage,
  mergeOlderPage,
  putItem,
} from "./thread-merge"

function thread(...seqs: number[]): ThreadState {
  return {
    ...EMPTY_THREAD,
    loaded: true,
    items: seqs.map((seq) => message(seq)),
    nextBefore: seqs[0] ?? null,
  }
}

function seqs(state: ThreadState) {
  return state.items.map((item) => item.seq)
}

describe("joinOverlapping", () => {
  it("doesn't repeat words both sides already have", () => {
    expect(joinOverlapping("the quick br", "quick brown")).toBe(
      "the quick brown",
    )
    expect(joinOverlapping("", "hello")).toBe("hello")
    expect(joinOverlapping("one", "two")).toBe("onetwo")
  })
})

describe("loading pages", () => {
  it("puts older items in front and moves the cursor", () => {
    const page = { items: [message(1), message(2)], nextBefore: null }
    const merged = mergeOlderPage(thread(3, 4), page)
    expect(seqs(merged)).toEqual([1, 2, 3, 4])
    expect(merged.nextBefore).toBeNull()
  })

  it("keeps items that arrived live while the first page loaded", () => {
    const live = putItem(EMPTY_THREAD, message(9))
    const page = { items: [message(7), message(8)], nextBefore: 7 }
    const merged = mergeLatestPage(live, page)
    expect(seqs(merged)).toEqual([7, 8, 9])
    expect(merged.loaded).toBe(true)
  })

  it("keeps older history after a reconnect when the page connects", () => {
    const page = { items: [message(4), message(5)], nextBefore: 4 }
    const merged = mergeLatestPage(thread(1, 2, 3, 4), page)
    expect(seqs(merged)).toEqual([1, 2, 3, 4, 5])
    expect(merged.nextBefore).toBe(1)
  })

  it("starts over from the page when messages were missed in between", () => {
    const page = { items: [message(50), message(51)], nextBefore: 50 }
    const merged = mergeLatestPage(thread(1, 2), page)
    expect(seqs(merged)).toEqual([50, 51])
    expect(merged.nextBefore).toBe(50)
  })

  it("joins a half-typed page with deltas that arrived meanwhile", () => {
    const early = appendDelta(EMPTY_THREAD, "m1", "there, you")
    const half = message(1, { text: "hi there,", status: "streaming" })
    const merged = mergeLatestPage(early, { items: [half], nextBefore: null })
    const [first] = merged.items
    expect(first?.type === "message" && first.message.text).toBe(
      "hi there, you",
    )
  })
})

describe("the outbox", () => {
  const sent = message(1, { role: "user", text: "hey" })
  const entry = {
    localId: 1,
    afterSeq: 0,
    text: "hey",
    attachments: [],
    createdAt: sent.message.createdAt,
    status: "sending" as const,
  }

  it("swaps one placeholder for the real message", () => {
    const twin = { ...entry, localId: 2 }
    const rest = settleOutbox([entry, twin], sent)
    expect(rest).toEqual([{ ...twin, afterSeq: sent.seq }])
    expect(settleOutbox(rest, sent)).toEqual(rest)
  })

  it("leaves failed messages and other people's alone", () => {
    const failed = { ...entry, status: "failed" as const }
    expect(settleOutbox([failed], sent)).toEqual([failed])
    const fromPea = message(2, { role: "pea", text: "hey" })
    expect(settleOutbox([entry], fromPea)).toEqual([entry])
  })
})
