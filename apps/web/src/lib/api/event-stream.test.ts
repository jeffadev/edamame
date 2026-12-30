import { API } from "@edamame/shared/routes"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { subscribeToEvents } from "./event-stream"

class FakeEventSource {
  static readonly OPEN = 1
  static all: FakeEventSource[] = []
  readyState = 0
  onopen: (() => void) | null = null
  onmessage: ((message: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeEventSource.all.push(this)
  }

  close() {
    this.readyState = 2
  }

  open() {
    this.readyState = FakeEventSource.OPEN
    this.onopen?.()
  }
}

function setup() {
  const handlers = { onEvent: vi.fn(), onOpen: vi.fn(), onDown: vi.fn() }
  const stop = subscribeToEvents(handlers)
  const latest = () => {
    const source = FakeEventSource.all.at(-1)
    if (!source) {
      throw new Error("Nothing connected")
    }
    return source
  }
  return { ...handlers, stop, latest }
}

beforeEach(() => {
  FakeEventSource.all = []
  vi.useFakeTimers()
  vi.stubGlobal("EventSource", FakeEventSource)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("subscribeToEvents", () => {
  it("passes on valid events and skips the rest", () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined)
    const { onEvent, stop, latest } = setup()
    expect(latest().url).toBe(API.events)
    const event = { type: "hello", serverTime: 1 }
    latest().onmessage?.({ data: JSON.stringify(event) })
    latest().onmessage?.({ data: '{"type":"from.the.future"}' })
    latest().onmessage?.({ data: "not json" })
    expect(onEvent.mock.calls).toEqual([[event]])
    warn.mockRestore()
    stop()
  })

  it("reconnects after a failure and says when it's back", () => {
    const { onOpen, onDown, stop, latest } = setup()
    latest().open()
    latest().onerror?.()
    expect(onDown).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(1000)
    expect(FakeEventSource.all).toHaveLength(2)
    latest().open()
    expect(onOpen).toHaveBeenCalledTimes(2)
    stop()
  })

  it("stays closed once stopped", () => {
    const { stop, latest } = setup()
    latest().onerror?.()
    stop()
    vi.advanceTimersByTime(60_000)
    expect(FakeEventSource.all).toHaveLength(1)
  })
})
