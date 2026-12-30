import type { UpdateStatus } from "@edamame/shared/updates"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api/api-error"
import { setApi } from "@/lib/api/client"
import { dispatchEvent, useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { pea, PEA_ID, updateStatus } from "@/test/fixtures"

import { UpdateNotice } from "./update-notice"

const CONFLICT = 409

/** A server that has `update`, and says it is installing when asked to. */
function serve(update: UpdateStatus) {
  const installUpdate = vi.fn(() =>
    Promise.resolve({ ...update, state: "installing" as const }),
  )
  setApi({
    ...createMockApi(),
    update: () => Promise.resolve(update),
    installUpdate,
  })
  useLive.setState({ update })
  return installUpdate
}

/** The page behind an open sheet is hidden from readers, the button with it. */
function cornerButton(name: string) {
  return screen.queryByRole("button", { name, hidden: true })
}

async function openSheet() {
  render(<UpdateNotice />)
  await userEvent.click(screen.getByRole("button", { name: "Update edamame" }))
  await screen.findByRole("heading", { name: "Update" })
}

describe("UpdateNotice", () => {
  beforeEach(() => {
    useLive.setState({ update: null, peas: {} })
  })

  it("is not there while nothing is newer", () => {
    render(<UpdateNotice />)
    expect(screen.queryByRole("button")).toBeNull()
    serve(updateStatus({ latest: null }))
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("says what is new, updates, and goes away when it is in", async () => {
    const installUpdate = serve(updateStatus())
    await openSheet()
    expect(screen.getByText("edamame 0.2.0")).toBeInTheDocument()
    expect(screen.getByText("You have 0.1.0")).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "What’s new" })
    expect(link).toHaveAttribute("href", "https://example.com/releases/v0.2.0")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
    expect(screen.queryByText(/in the middle of something/)).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: "Update" }))
    expect(installUpdate).toHaveBeenCalledOnce()
    expect(
      await screen.findByRole("button", { name: "Updating…" }),
    ).toBeDisabled()
    expect(
      screen.getByText("edamame restarts in a moment."),
    ).toBeInTheDocument()
    expect(cornerButton("Updating edamame")).toBeInTheDocument()

    dispatchEvent({
      type: "update.status",
      update: updateStatus({ current: "0.2.0", latest: null }),
    })
    expect(await screen.findByText("You’re up to date.")).toBeInTheDocument()
    expect(screen.getByText("edamame 0.2.0")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Updating…" })).toBeNull()
    expect(cornerButton("Updating edamame")).toBeNull()
    expect(cornerButton("Update edamame")).toBeNull()
  })

  it("says first which pea updating would stop", async () => {
    serve(updateStatus())
    useLive.setState({ peas: { [PEA_ID]: pea({ status: "thinking" }) } })
    await openSheet()
    expect(
      screen.getByText(
        "Mabel is in the middle of something. Updating stops it.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Update" })).toBeEnabled()
  })

  it("gives the command where the server cannot update itself", async () => {
    const user = userEvent.setup()
    serve(updateStatus({ canInstall: false }))
    render(<UpdateNotice />)
    await user.click(screen.getByRole("button", { name: "Update edamame" }))
    expect(
      await screen.findByText(
        "Run this on the computer edamame is installed on.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Update" })).toBeNull()
    await user.click(screen.getByRole("button", { name: /^edamame update/ }))
    await expect
      .poll(() => navigator.clipboard.readText())
      .toBe("edamame update")
  })

  it("offers another try after one that failed, and the command", async () => {
    const installUpdate = serve(updateStatus({ state: "failed" }))
    await openSheet()
    expect(screen.getByRole("alert")).toHaveTextContent(
      "That didn’t go through. Nothing was changed.",
    )
    expect(
      screen.getByText(
        "If it keeps failing, run this on the computer edamame is installed on.",
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /^edamame update/ }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(installUpdate).toHaveBeenCalledOnce()
    expect(
      await screen.findByRole("button", { name: "Updating…" }),
    ).toBeDisabled()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("says so when the server will not start the update", async () => {
    serve(updateStatus()).mockRejectedValueOnce(
      new ApiError(CONFLICT, "update_busy", "An update is already going."),
    )
    await openSheet()
    await userEvent.click(screen.getByRole("button", { name: "Update" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An update is already going.",
    )
    expect(screen.getByRole("button", { name: "Update" })).toBeEnabled()
  })
})
