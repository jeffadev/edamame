import {
  MESSAGE_TEXT_MAX,
  sendMessageInputSchema,
} from "@edamame/shared/thread"
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { openThread, retryMessage, sendMessage } from "@/lib/live/actions"
import { EMPTY_THREAD } from "@/lib/live/state"
import { dispatchEvent, useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { message, NOON, PEA_ID } from "@/test/fixtures"

import { buildThreadRows } from "./thread-rows"

function bubbles() {
  const { threads, outbox } = useLive.getState()
  const items = threads[PEA_ID]?.items ?? []
  return buildThreadRows(items, outbox[PEA_ID], PEA_ID).filter(
    (row) => row.type === "bubble",
  )
}

function send(text: string) {
  return sendMessage(PEA_ID, { text, attachments: [] })
}

describe("sending after a failure", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockReturnValue(undefined)
    // The phone is ahead of the server.
    vi.spyOn(Date, "now").mockReturnValue(NOON + 60_000)
    useLive.setState({
      threads: {
        [PEA_ID]: { ...EMPTY_THREAD, loaded: true, items: [message(1)] },
      },
      outbox: {},
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each(["post", "stream"])(
    "keeps the next message and reply below a rejected text (%s first)",
    async (first) => {
      const sent = message(3, { role: "user", text: "short" })
      const event = { type: "thread.item", peaId: PEA_ID, item: sent } as const
      setApi({
        ...createMockApi(),
        sendMessage: (_peaId, input) => {
          sendMessageInputSchema.parse(input)
          if (first === "stream") {
            dispatchEvent(event)
          }
          return Promise.resolve({ item: sent, turnId: "t1" })
        },
      })
      const long = "a".repeat(MESSAGE_TEXT_MAX + 1)
      await send(long)
      const last = bubbles().at(-1)
      assert(last?.outbox?.status === "failed")
      await send("short")
      if (first === "post") {
        dispatchEvent(event)
      }
      dispatchEvent({ type: "thread.item", peaId: PEA_ID, item: message(4) })

      const rows = bubbles()
      const order = ["m1", last.key, "m3", "m4"]
      expect(rows.map((row) => row.key)).toEqual(order)
      expect(rows[1]?.message.text).toBe(long)
      expect(rows[1]?.outbox).toBe(last.outbox)
      expect(rows[2]?.isDelivered).toBe(true)
      await retryMessage(PEA_ID, last.outbox)
      const retried = bubbles()
      expect(retried.map((row) => row.key)).toEqual(order)
      expect(retried[1]?.outbox?.status).toBe("failed")
      expect(retried[2]?.isDelivered).toBe(true)
    },
  )

  it("keeps a second text below the first when both are in flight", async () => {
    const sent = message(2, { role: "user", text: "first" })
    setApi({
      ...createMockApi(),
      sendMessage: vi
        .fn()
        .mockResolvedValueOnce({ item: sent, turnId: "t1" })
        .mockRejectedValueOnce(new Error("offline")),
    })
    await Promise.all([send("first"), send("second")])
    expect(bubbles().map((row) => row.message.text)).toEqual([
      "message 1",
      "first",
      "second",
    ])
  })

  it("keeps only new sends below a successful retry", async () => {
    const sent = message(2, { role: "user", text: "first" })
    const offline = new Error("offline")
    setApi({
      ...createMockApi(),
      sendMessage: vi
        .fn()
        .mockRejectedValueOnce(offline)
        .mockRejectedValueOnce(offline)
        .mockResolvedValueOnce({ item: sent, turnId: "t1" })
        .mockRejectedValueOnce(offline),
    })
    await send("first")
    await send("second")
    const first = bubbles()[1]?.outbox
    assert(first)
    await Promise.all([retryMessage(PEA_ID, first), send("third")])
    expect(bubbles().map((row) => row.message.text)).toEqual([
      "message 1",
      "second",
      "first",
      "third",
    ])
  })

  it.each([false, true])(
    "puts a failure during loading after history (live reply first: %s)",
    async (hasLiveReply) => {
      useLive.setState({ threads: {} })
      const reply = message(4)
      setApi({
        ...createMockApi(),
        thread: () =>
          Promise.resolve({
            items: hasLiveReply ? [message(1), reply] : [message(1)],
            nextBefore: null,
          }),
        sendMessage: vi.fn().mockRejectedValue(new Error("offline")),
      })
      const opening = openThread(PEA_ID)
      const sending = send("failed")
      if (hasLiveReply) {
        dispatchEvent({ type: "thread.item", peaId: PEA_ID, item: reply })
      }
      await Promise.all([opening, sending])
      expect(bubbles().map((row) => row.message.text)).toEqual(
        hasLiveReply
          ? ["message 1", "failed", "message 4"]
          : ["message 1", "failed"],
      )
    },
  )
})
