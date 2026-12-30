import type { ComputerStatus } from "@edamame/shared/computer"
import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useLive } from "@/lib/live/store"

import { ScreenSignal, SIGNAL_LINGER_MS } from "./screen-signal"

const RUNNING: ComputerStatus = {
  state: "running",
  detail: null,
  runtime: null,
  image: null,
  startedAt: null,
  memoryBytes: null,
  memoryLimitBytes: null,
  cpuPercent: null,
  screen: null,
  screenUserPeaId: null,
}

function giveScreenTo(screenUserPeaId: string | null) {
  act(() => {
    useLive.setState({ computer: { ...RUNNING, screenUserPeaId } })
  })
}

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function icon() {
  return screen.queryByRole("button", { name: "See the screen" })
}

describe("ScreenSignal", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    giveScreenTo(null)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows only while this pea has the screen", () => {
    render(<ScreenSignal peaId="mabel" />)
    expect(icon()).toBeNull()
    giveScreenTo("otis")
    expect(icon()).toBeNull()
    giveScreenTo("mabel")
    expect(icon()).not.toBeNull()
  })

  it("stays through a short pause, then goes", () => {
    render(<ScreenSignal peaId="mabel" />)
    giveScreenTo("mabel")
    giveScreenTo(null)
    pass(SIGNAL_LINGER_MS - 1)
    expect(icon()).not.toBeNull()
    giveScreenTo("mabel")
    pass(SIGNAL_LINGER_MS * 2)
    expect(icon()).not.toBeNull()
    giveScreenTo(null)
    pass(SIGNAL_LINGER_MS)
    expect(icon()).toBeNull()
  })
})
