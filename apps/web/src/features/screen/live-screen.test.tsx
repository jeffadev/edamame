import type { ComputerStatus } from "@edamame/shared/computer"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import type { ScreenHandlers } from "@/lib/api/screen-session"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import {
  closeScreen,
  handBack,
  helpOnScreen,
  useScreenView,
  watchScreen,
} from "@/lib/screen-view"

import { LiveScreen } from "./live-screen"
import { ScreenSheet } from "./screen-sheet"

const session = {
  setControl: vi.fn(),
  focus: vi.fn(),
  pressKey: vi.fn(),
  close: vi.fn(),
}
let handlers: ScreenHandlers | null = null
let shownPeaId: string | null = null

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

async function openAndConnect() {
  const view = render(
    <LiveScreen onClose={closeScreen} onHandBack={handBack} />,
  )
  await vi.waitFor(() => {
    expect(handlers).not.toBeNull()
  })
  act(() => {
    handlers?.onConnect()
  })
  return view
}

describe("LiveScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    handlers = null
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    setApi({
      ...createMockApi(),
      loadScreen: () =>
        Promise.resolve((_target, peaId, given) => {
          shownPeaId = peaId
          handlers = given
          return session
        }),
    })
    useLive.setState({ computer: RUNNING })
    closeScreen()
  })

  it("only watches until you take over, and again once you hand back", async () => {
    const user = userEvent.setup()
    watchScreen()
    await openAndConnect()
    expect(session.setControl).toHaveBeenLastCalledWith(false)
    expect(screen.queryByLabelText("Paste from device")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Take over" }))
    expect(session.setControl).toHaveBeenLastCalledWith(true)
    expect(screen.getByLabelText("Paste from device")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Hand back" }))
    expect(screen.queryByLabelText("Paste from device")).toBeNull()
    expect(session.setControl).toHaveBeenLastCalledWith(false)
  })

  it("replaces the controls during paste and clears the field on losing control", async () => {
    const user = userEvent.setup()
    helpOnScreen("mabel", vi.fn())
    await openAndConnect()
    await user.click(screen.getByLabelText("Paste from device"))
    await user.paste("not sent")
    expect(screen.queryByLabelText("Close the screen")).toBeNull()
    expect(screen.queryByRole("button", { name: "Hand back" })).toBeNull()
    act(() => {
      handBack()
    })
    expect(screen.queryByLabelText("Text to paste")).toBeNull()
    expect(session.pressKey).not.toHaveBeenCalled()
  })

  it("discards a pending paste when another pea needs help", async () => {
    const user = userEvent.setup()
    helpOnScreen("mabel", vi.fn())
    await openAndConnect()
    await user.click(screen.getByLabelText("Paste from device"))
    await user.paste("only for the first window")
    const first = handlers
    act(() => {
      helpOnScreen("otis", vi.fn())
    })
    await vi.waitFor(() => {
      expect(handlers).not.toBe(first)
    })
    act(() => handlers?.onConnect())
    await user.click(screen.getByLabelText("Paste from device"))
    expect(screen.getByLabelText("Text to paste")).toHaveValue("")
    expect(session.pressKey).not.toHaveBeenCalled()
  })

  it("turns to another pea's window without opening anew", async () => {
    watchScreen("mabel")
    await openAndConnect()
    expect(shownPeaId).toBe("mabel")
    act(() => {
      watchScreen("otis")
    })
    await vi.waitFor(() => {
      expect(shownPeaId).toBe("otis")
    })
    expect(session.close).toHaveBeenCalledOnce()
  })

  it("opens in control for a stuck pea, and says when you're done", async () => {
    const user = userEvent.setup()
    const onHandBack = vi.fn()
    helpOnScreen("mabel", onHandBack)
    await openAndConnect()
    expect(session.setControl).toHaveBeenLastCalledWith(true)
    await user.click(screen.getByRole("button", { name: "Hand back" }))
    expect(onHandBack).toHaveBeenCalledOnce()
    closeScreen()
    expect(onHandBack).toHaveBeenCalledOnce()
  })

  it("goes back to the chat on a phone, once handed back", async () => {
    // jsdom's <dialog> has neither of these.
    HTMLDialogElement.prototype.showModal = vi.fn()
    HTMLDialogElement.prototype.close = vi.fn()
    const onHandBack = vi.fn()
    helpOnScreen("mabel", onHandBack)
    render(<ScreenSheet />)
    await userEvent.click(
      screen.getByRole("button", { name: "Hand back", hidden: true }),
    )
    expect(onHandBack).toHaveBeenCalledOnce()
    expect(useScreenView.getState().isOpen).toBe(false)
  })

  it("never stays in control after closing, nor counts as done", async () => {
    const onHandBack = vi.fn()
    helpOnScreen("mabel", onHandBack)
    const { unmount } = await openAndConnect()
    await userEvent.click(
      screen.getByRole("button", { name: "Close the screen" }),
    )
    unmount()
    expect(onHandBack).not.toHaveBeenCalled()
    expect(session.close).toHaveBeenCalledOnce()
    act(() => {
      watchScreen()
    })
    expect(useScreenView.getState().isControlling).toBe(false)
  })

  it("comes back by itself, still in control, after a drop", async () => {
    const user = userEvent.setup()
    helpOnScreen("mabel", vi.fn())
    await openAndConnect()
    await user.click(screen.getByLabelText("Paste from device"))
    await user.paste("never replay this")
    const first = handlers
    session.setControl.mockClear()
    act(() => first?.onLost())
    expect(screen.queryByLabelText("Text to paste")).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("Trying again")
    await vi.waitFor(
      () => {
        expect(handlers).not.toBe(first)
      },
      { timeout: 2000 },
    )
    act(() => handlers?.onConnect())
    expect(session.setControl).toHaveBeenLastCalledWith(true)
    await user.click(screen.getByLabelText("Paste from device"))
    expect(screen.getByLabelText("Text to paste")).toHaveValue("")
    expect(session.pressKey).not.toHaveBeenCalled()
  })

  it("says so when the computer isn't running", () => {
    useLive.setState({ computer: { ...RUNNING, state: "stopped" } })
    render(<LiveScreen onClose={closeScreen} onHandBack={handBack} />)
    expect(screen.getByRole("status")).toHaveTextContent("isn’t running")
    expect(screen.getByRole("button", { name: "Take over" })).toBeDisabled()
    expect(handlers).toBeNull()
  })
})
