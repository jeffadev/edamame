import type { Attachment } from "@edamame/shared/thread"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { BubbleAttachments } from "./bubble-attachments"

const FILE: Attachment = {
  id: "1",
  kind: "file",
  name: "Plan.pdf",
  mime: "application/pdf",
  url: "/api/attachments/1",
  size: 4,
}

function show(file = FILE) {
  const user = userEvent.setup()
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("plan"))
  const canShare = vi.fn(() => true)
  const share = vi.fn<typeof navigator.share>().mockResolvedValue(undefined)
  const writeText = vi
    .fn<typeof navigator.clipboard.writeText>()
    .mockResolvedValue(undefined)
  const userActivation = { isActive: true }
  vi.stubGlobal("fetch", request)
  vi.stubGlobal("navigator", {
    standalone: true,
    canShare,
    share,
    userActivation,
    clipboard: { writeText },
  })
  render(<BubbleAttachments attachments={[file]} />)

  async function click(name: string) {
    await user.click(await screen.findByRole("button", { name }))
  }

  return { click, request, canShare, share, writeText, userActivation }
}

describe("Attachments in an iOS Home Screen app", () => {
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

  it("shares only the original file and returns to chat on native cancellation", async () => {
    const { click, request, canShare, share } = show()
    share.mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"))
    expect(request).not.toHaveBeenCalled()
    expect(screen.queryByRole("link")).toBeNull()
    await click("Share Plan.pdf")
    const original = share.mock.calls[0]?.[0]?.files?.[0]
    expect(original).toBeInstanceOf(File)
    expect(await original?.text()).toBe("plan")
    expect(original).toMatchObject({ name: FILE.name, type: FILE.mime })
    expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [original] })
    expect(share).toHaveBeenCalledExactlyOnceWith({ files: [original] })
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("aborts an in-flight download when going back to chat", async () => {
    const { click, request, share } = show()
    request.mockReturnValueOnce(new Promise<Response>(() => undefined))
    await click("Share Plan.pdf")
    const signal = request.mock.calls[0]?.[1]?.signal
    expect(signal?.aborted).toBe(false)
    await click("Back to chat")
    expect(signal?.aborted).toBe(true)
    expect(share).not.toHaveBeenCalled()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("offers a link without fetching when sharing is unavailable", async () => {
    const { click, request } = show()
    vi.stubGlobal("navigator", { standalone: true })
    await click("Share Plan.pdf")
    expect(request).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("keeps Back available if the device refuses sharing and copying", async () => {
    const { click, share, writeText } = show()
    share.mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"))
    writeText.mockRejectedValueOnce(new Error("Clipboard unavailable"))
    await click("Share Plan.pdf")
    expect(writeText).not.toHaveBeenCalled()
    await click("Copy link")
    expect(await screen.findByText(/Couldn’t copy the link/)).toBeVisible()
    expect(screen.queryByRole("link")).toBeNull()
    await click("Back to chat")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("copies a link only on request for an unsupported file and goes back to the preview", async () => {
    const { click, canShare, share, writeText } = show({
      ...FILE,
      kind: "image",
      name: "Plan.png",
      mime: "image/png",
    })
    canShare.mockReturnValue(false)
    await click("Open Plan.png")
    await click("Share Plan.png")
    expect(share).not.toHaveBeenCalled()
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByRole("link")).toBeNull()
    await click("Copy link")
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      new URL(FILE.url, location.href).href,
    )
    await click("Back to preview")
    expect(screen.getByRole("dialog", { name: "Plan.png" })).toBeVisible()
    await click("Back to chat")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("keeps the file ready for a fresh tap if user activation expired", async () => {
    const { click, request, share, userActivation } = show()
    userActivation.isActive = false
    await click("Share Plan.pdf")
    expect(share).not.toHaveBeenCalled()
    userActivation.isActive = true
    await click("Share file")
    expect(request).toHaveBeenCalledTimes(1)
    expect(share).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("closes only the share dialog on Escape over a preview", async () => {
    const { click, canShare } = show({ ...FILE, name: "Game.pgn" })
    canShare.mockReturnValue(false)
    await click("Open Game.pgn")
    await click("Share Game.pgn")
    const dialog = screen.getByRole("dialog", { name: "Share Game.pgn" })
    fireEvent(dialog, new Event("cancel", { cancelable: true }))
    expect(dialog).not.toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Game.pgn" })).toBeVisible()
  })

  it("retries a failed download in place", async () => {
    const { click, request, share } = show()
    request.mockResolvedValueOnce(new Response(null, { status: 503 }))
    await click("Share Plan.pdf")
    expect(share).not.toHaveBeenCalled()
    await click("Try again")
    expect(request).toHaveBeenCalledTimes(2)
    expect(share).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
