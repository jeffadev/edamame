import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { closeScreen, handBack, useScreenView } from "@/lib/screen-view"
import { message, NOON, PEA_ID } from "@/test/fixtures"

import { HelpCard } from "./help-card"

const HELP = message(1, { role: "system", noteKind: "needs_help" })
const DONE = message(1, { ...HELP.message, helpDoneAt: NOON })
const helpDone = vi.fn()

async function openFromCard() {
  render(<HelpCard message={HELP.message} isAnswered={false} />)
  await userEvent.click(screen.getByRole("button", { name: "Open the screen" }))
  expect(useScreenView.getState().isControlling).toBe(true)
}

describe("HelpCard", () => {
  beforeEach(() => {
    helpDone.mockReset().mockResolvedValue(DONE)
    setApi({ ...createMockApi(), helpDone })
    useLive.setState({ threads: {} })
    closeScreen()
  })

  it("is done once the screen is handed back", async () => {
    await openFromCard()
    act(handBack)
    expect(helpDone).toHaveBeenCalledExactlyOnceWith(HELP.message.id)
    await vi.waitFor(() => {
      expect(useLive.getState().threads[PEA_ID]?.items).toEqual([DONE])
    })
  })

  it("stays open when the screen is only closed", async () => {
    await openFromCard()
    act(closeScreen)
    expect(helpDone).not.toHaveBeenCalled()
    expect(useScreenView.getState().isControlling).toBe(false)
    expect(
      screen.getByRole("button", { name: "Open the screen" }),
    ).toBeInTheDocument()
  })

  it("can be tried again when handing back fails", async () => {
    helpDone.mockRejectedValueOnce(new Error("offline"))
    await openFromCard()
    act(handBack)
    await userEvent.click(
      screen.getByRole("button", { name: "Open the screen" }),
    )
    act(handBack)
    expect(helpDone).toHaveBeenCalledTimes(2)
  })

  it("shows a finished card without a button", () => {
    render(<HelpCard message={DONE.message} isAnswered />)
    expect(screen.getByText("Done")).toBeInTheDocument()
    expect(screen.getByText(HELP.message.text)).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
