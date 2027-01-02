import type { UpdateStatus } from "@edamame/shared/updates"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { updateStatus } from "@/test/fixtures"

import { UpdateRow } from "./update-row"

const UP_TO_DATE = updateStatus({ latest: null })

function show(answer: () => Promise<UpdateStatus>) {
  const checkForUpdate = vi.fn(answer)
  setApi({ ...createMockApi(), checkForUpdate })
  render(<UpdateRow />)
  return checkForUpdate
}

function checkButton() {
  return screen.getByRole("button", { name: /^Check for updates/ })
}

describe("UpdateRow", () => {
  beforeEach(() => {
    useLive.setState({ update: UP_TO_DATE, peas: {} })
  })

  it("asks once, and says when there is nothing newer", async () => {
    let answer: ((update: UpdateStatus) => void) | undefined
    const checkForUpdate = show(
      () =>
        new Promise((resolve) => {
          answer = resolve
        }),
    )
    await userEvent.dblClick(checkButton())
    expect(checkForUpdate).toHaveBeenCalledOnce()
    expect(screen.getByRole("status")).toHaveTextContent("Checking…")
    answer?.(UP_TO_DATE)
    expect(await screen.findByText("Up to date")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("opens the sheet when it finds one", async () => {
    show(() => Promise.resolve(updateStatus()))
    await userEvent.click(checkButton())
    expect(
      await screen.findByRole("heading", { name: "Update" }),
    ).toBeInTheDocument()
    expect(screen.getByText("edamame 0.2.0")).toBeInTheDocument()
    expect(screen.getByText("Update to 0.2.0")).toBeInTheDocument()
  })

  it("does not claim to be up to date when it could not ask", async () => {
    show(() => Promise.reject(new Error("offline")))
    await userEvent.click(checkButton())
    await vi.waitFor(() => {
      expect(screen.getByRole("status")).toBeEmptyDOMElement()
    })
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("offers an update that is known already, without asking", async () => {
    useLive.setState({ update: updateStatus() })
    const checkForUpdate = show(() => Promise.resolve(updateStatus()))
    await userEvent.click(
      screen.getByRole("button", { name: "Update to 0.2.0" }),
    )
    expect(
      await screen.findByRole("heading", { name: "Update" }),
    ).toBeInTheDocument()
    expect(checkForUpdate).not.toHaveBeenCalled()
  })

  it("is not there when the server doesn't know its version", () => {
    useLive.setState({ update: updateStatus({ current: null, latest: null }) })
    render(<UpdateRow />)
    expect(screen.queryByRole("button")).toBeNull()
  })
})
