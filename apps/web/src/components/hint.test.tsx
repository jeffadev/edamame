import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { HintProvider } from "./hint"
import { IconButton } from "./icon-button"
import { TopDialog } from "./top-dialog"

function hoverDevice(matches: boolean) {
  const media = Object.assign(new EventTarget(), { matches })
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(hover: hover)" ? media : new EventTarget(),
  )
  return media
}

describe("Hints", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("keeps a dialog's first button usable without a lingering hint on touch", async () => {
    hoverDevice(false)
    // jsdom doesn't focus the first control on opening a modal.
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true
        this.querySelector("button")?.focus()
      },
      close(this: HTMLDialogElement) {
        this.open = false
      },
    })
    const user = userEvent.setup()
    const close = vi.fn()
    render(
      <HintProvider>
        <TopDialog label="Screen" onClose={close}>
          <IconButton label="Close the screen" onClick={close} />
        </TopDialog>
      </HintProvider>,
    )
    const button = screen.getByRole("button", { name: "Close the screen" })
    expect(button).toHaveFocus()
    expect(screen.queryByText("Close the screen")).toBeNull()
    await user.click(button)
    expect(close).toHaveBeenCalledTimes(1)
    expect(screen.queryByText("Close the screen")).toBeNull()
  })

  it("hides an open keyboard hint without moving focus when hover goes away", async () => {
    const media = hoverDevice(true)
    const user = userEvent.setup()
    render(
      <HintProvider>
        <IconButton label="Close the screen" />
      </HintProvider>,
    )
    const button = screen.getByRole("button", { name: "Close the screen" })
    await user.tab()
    expect(await screen.findByText("Close the screen")).toBeInTheDocument()
    act(() => {
      media.matches = false
      media.dispatchEvent(new Event("change"))
    })
    await waitFor(() => {
      expect(screen.queryByText("Close the screen")).toBeNull()
    })
    expect(button).toHaveFocus()
  })
})
