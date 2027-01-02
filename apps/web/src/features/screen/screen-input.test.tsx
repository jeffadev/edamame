import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ScreenInput } from "./screen-input"

const onKey = vi.fn()
const onDone = vi.fn()

function button(name: string) {
  return screen.getByRole("button", { name })
}

async function openPaste() {
  const user = userEvent.setup()
  render(<ScreenInput onKey={onKey} onDone={onDone} />)
  await user.click(button("Paste from device"))
  return user
}

describe("pasting on the computer", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("waits for confirmation and types the whole line exactly once", async () => {
    const user = await openPaste()
    const field = screen.getByLabelText("Text to paste")
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute("type", "password")
    expect(field).not.toHaveAttribute("name")
    expect(button("Paste")).toBeDisabled()
    const text = '  Ab9!# \\~"$%/+'.padEnd(4096, " ")
    await user.paste(text)
    expect(field).toHaveValue(text)
    await user.keyboard("{Enter}")
    expect(onKey).not.toHaveBeenCalled()
    await user.click(button("Paste"))
    expect(onKey.mock.calls).toEqual(Array.from(text, (c) => [c.charCodeAt(0)]))
    expect(onDone).toHaveBeenCalledOnce()
    expect(field).toHaveValue("")
    expect(field).not.toBeInTheDocument()
  })

  it.each(["a\nb", "a\rb", "a\tb", "a\u001bb", "a漢b", "x".repeat(4097)])(
    "rejects an unsafe paste in full (case %#)",
    async (text) => {
      const user = await openPaste()
      await user.paste("previous")
      await user.paste(text)
      expect(screen.getByRole("alert")).not.toHaveTextContent(text)
      expect(button("Paste")).toBeDisabled()
      expect(screen.getByLabelText("Text to paste")).toHaveValue("")
      expect(onKey).not.toHaveBeenCalled()
      await user.paste("ok")
      await user.click(button("Paste"))
      expect(onKey.mock.calls).toEqual([[111], [107]])
    },
  )

  it("forgets the text on cancellation and never types it", async () => {
    const user = await openPaste()
    await user.paste("discard me")
    await user.keyboard("{Escape}")
    await user.click(button("Paste from device"))
    expect(screen.getByLabelText("Text to paste")).toHaveValue("")
    await user.paste("discard this too")
    await user.click(button("Cancel"))
    expect(onKey).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledTimes(2)
  })

  it("clears an interrupted paste without retrying or showing the text", async () => {
    const user = await openPaste()
    onKey.mockImplementationOnce(() => {
      throw new Error("failed to type abc")
    })
    await user.paste("abc")
    await user.click(button("Paste"))
    expect(onKey).toHaveBeenCalledOnce()
    expect(screen.getByRole("alert")).not.toHaveTextContent("abc")
    expect(screen.getByLabelText("Text to paste")).toHaveValue("")
    expect(button("Paste")).toBeDisabled()
  })

  it("also asks before forwarding a paste from the phone keyboard", async () => {
    const user = userEvent.setup()
    render(<ScreenInput onKey={onKey} onDone={onDone} />)
    await user.click(button("Keyboard"))
    await user.paste("abc")
    expect(onKey).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Text to paste")).toHaveValue("abc")
    await user.click(button("Paste"))
    expect(onKey.mock.calls).toEqual([[97], [98], [99]])
  })

  it("catches a phone paste reported only as an input event", async () => {
    const user = userEvent.setup()
    render(<ScreenInput onKey={onKey} onDone={onDone} />)
    await user.click(button("Keyboard"))
    fireEvent.input(screen.getByLabelText("Type on the screen"), {
      inputType: "insertFromPaste",
      data: "a\tb",
      target: { value: "a\tb" },
    })
    expect(onKey).not.toHaveBeenCalled()
    expect(screen.getByRole("alert")).toHaveTextContent("tabs")
    expect(button("Paste")).toBeDisabled()
  })

  it("checks the original paste even if the field already removed a newline", async () => {
    await openPaste()
    const field = screen.getByLabelText("Text to paste")
    fireEvent.input(field, {
      inputType: "insertFromPaste",
      data: "a\nb",
      target: { value: "ab" },
    })
    expect(field).toHaveValue("")
    expect(button("Paste")).toBeDisabled()
    expect(onKey).not.toHaveBeenCalled()
  })
})
