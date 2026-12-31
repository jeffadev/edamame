import type { ComputerStatus } from "@edamame/shared/computer"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useLive } from "@/lib/live/store"
import { useScreenView, watchScreen } from "@/lib/screen-view"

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
  screenUserPeaIds: [],
  screenUserPeaId: null,
}

function giveScreenTo(...screenUserPeaIds: string[]) {
  act(() => {
    useLive.setState({ computer: { ...RUNNING, screenUserPeaIds } })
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
    giveScreenTo()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows only while this pea has the screen", () => {
    render(<ScreenSignal peaId="mabel" />)
    expect(icon()).toBeNull()
    giveScreenTo("otis")
    expect(icon()).toBeNull()
    giveScreenTo("mabel", "otis")
    expect(icon()).not.toBeNull()
  })

  it("opens this pea's window, also when another's is open", () => {
    watchScreen("otis")
    giveScreenTo("mabel", "otis")
    render(<ScreenSignal peaId="mabel" />)
    const button = screen.getByRole("button", { name: "See the screen" })
    expect(button).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(button)
    expect(useScreenView.getState()).toMatchObject({
      isOpen: true,
      peaId: "mabel",
    })
    fireEvent.click(button)
    expect(useScreenView.getState().isOpen).toBe(false)
  })

  it("stays through a short pause, then goes", () => {
    render(<ScreenSignal peaId="mabel" />)
    giveScreenTo("mabel")
    giveScreenTo()
    pass(SIGNAL_LINGER_MS - 1)
    expect(icon()).not.toBeNull()
    giveScreenTo("mabel")
    pass(SIGNAL_LINGER_MS * 2)
    expect(icon()).not.toBeNull()
    giveScreenTo()
    pass(SIGNAL_LINGER_MS)
    expect(icon()).toBeNull()
  })
})
