import type { Attachment } from "@edamame/shared/thread"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { BubbleAttachments } from "./bubble-attachments"

const PICTURE: Attachment = {
  id: "1",
  kind: "image",
  name: "Garden.png",
  mime: "image/png",
  url: "/api/attachments/1",
  size: 1024,
}
const REPORT: Attachment = {
  id: "2",
  kind: "file",
  name: "Report.HTML",
  mime: "text/html; charset=utf-8",
  url: "/api/attachments/2",
  size: 48,
}
const ARCHIVE: Attachment = {
  ...REPORT,
  id: "3",
  name: "Garden.zip",
  mime: "application/zip",
  url: "/api/attachments/3",
}
const NOTES: Attachment = {
  ...REPORT,
  id: "4",
  name: "Notes.txt",
  mime: "text/plain",
  url: "/api/attachments/4",
}
const GAME: Attachment = {
  ...REPORT,
  id: "5",
  name: "Game.PGN",
  mime: "application/octet-stream",
  url: "/api/attachments/5",
}

function show() {
  const user = userEvent.setup()
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal("fetch", request)
  render(
    <BubbleAttachments attachments={[PICTURE, REPORT, ARCHIVE, NOTES, GAME]} />,
  )

  async function open(file: Attachment) {
    const trigger = screen.getByRole("button", { name: `Open ${file.name}` })
    await user.click(trigger)
    const dialog = screen.getByRole("dialog", { name: file.name })
    const back = within(dialog).getByRole("button", { name: "Back to chat" })
    const download = within(dialog).getByRole("link", {
      name: `Download ${file.name}`,
    })
    expect(download).toHaveAttribute("href", file.url)
    expect(download).toHaveAttribute("download", file.name)
    return { trigger, dialog, back }
  }

  return { user, request, open }
}

describe("BubbleAttachments", () => {
  beforeAll(() => {
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true
      },
      close(this: HTMLDialogElement) {
        this.open = false
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("keeps the thread in place while zooming and returning from a picture", async () => {
    const { user, open } = show()
    const { trigger, dialog, back } = await open(PICTURE)
    expect(within(dialog).getByRole("img")).toHaveAttribute("src", PICTURE.url)
    await user.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(screen.getByRole("button", { name: "Fit to screen" })).toBeVisible()
    await user.click(back)
    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toBeVisible()
  })

  it("can retry a picture that failed to load without leaving the viewer", async () => {
    const { user, open } = show()
    const { dialog, back } = await open(PICTURE)
    const viewer = within(dialog)
    fireEvent.error(viewer.getByRole("img"))
    expect(back).toBeEnabled()
    await user.click(viewer.getByRole("button", { name: "Try again" }))
    expect(viewer.getByRole("img")).toHaveAttribute("src", PICTURE.url)
    await user.click(back)
    expect(dialog).not.toBeInTheDocument()
  })

  it("previews HTML only on request and lets Escape close it", async () => {
    const { request, open } = show()
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(new Response("<h1>Garden plan</h1>"))
    const { dialog } = await open(REPORT)
    const preview = await within(dialog).findByTitle(REPORT.name)
    expect(preview).toHaveAttribute(
      "srcdoc",
      expect.stringContaining("Garden plan"),
    )
    expect(preview).toHaveAttribute("sandbox", "")
    expect(preview).toHaveAttribute("referrerpolicy", "no-referrer")
    expect(request).toHaveBeenCalledExactlyOnceWith(
      REPORT.url,
      expect.objectContaining({ mode: "same-origin", redirect: "error" }),
    )
    // Escape fires cancel on a native dialog.
    fireEvent(dialog, new Event("cancel", { cancelable: true }))
    expect(dialog).not.toBeInTheDocument()
  })

  it("shows markup in a text file as plain text", async () => {
    const { request, open } = show()
    const markup = "<b>Garden plan</b>"
    request.mockResolvedValueOnce(new Response(markup))
    const { dialog } = await open(NOTES)
    expect(await within(dialog).findByText(markup)).toBeVisible()
    expect(dialog.querySelector("iframe")).toBeNull()
  })

  it("keeps a chess game in the thread with the moves intact and a way back", async () => {
    const { user, request, open } = show()
    const game = '[Site "Café"]\n\n1. e4 e5 {<b>Open game</b>} *\n'
    request.mockResolvedValueOnce(new Response(game))
    const { dialog, back, trigger } = await open(GAME)
    const moves = await within(dialog).findByText(/1\. e4 e5/)
    expect(moves.textContent).toBe(game)
    expect(moves.childElementCount).toBe(0)
    await user.click(back)
    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toBeVisible()
  })

  it("keeps Back available on failure and cancels a retry on close", async () => {
    const { user, request, open } = show()
    request.mockResolvedValueOnce(new Response(null, { status: 404 }))
    request.mockReturnValueOnce(new Promise<Response>(() => undefined))
    const { dialog, back } = await open(REPORT)
    const retry = await screen.findByRole("button", { name: "Try again" })
    expect(back).toBeEnabled()
    await user.click(retry)
    const signal = request.mock.calls[1]?.[1]?.signal
    expect(signal?.aborted).toBe(false)
    await user.click(back)
    expect(signal?.aborted).toBe(true)
    expect(dialog).not.toBeInTheDocument()
  })

  it("downloads a file it cannot preview in one tap", () => {
    const { request } = show()
    const link = screen.getByRole("link", { name: `Download ${ARCHIVE.name}` })
    expect(link).toHaveAttribute("href", ARCHIVE.url)
    expect(link).toHaveAttribute("download", ARCHIVE.name)
    expect(
      screen.queryByRole("button", { name: `Open ${ARCHIVE.name}` }),
    ).toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it("keeps download and Back available for a file with nothing to show", async () => {
    const { user, request, open } = show()
    request.mockResolvedValueOnce(new Response(" "))
    const { dialog, back } = await open(NOTES)
    expect(
      await within(dialog).findByText("No preview available"),
    ).toBeVisible()
    await user.click(back)
    expect(dialog).not.toBeInTheDocument()
  })
})
