import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { spaceAboveKeyboard, trackKeyboard } from "./viewport"

const PAGE_HEIGHT = 560

describe("spaceAboveKeyboard", () => {
  it("gives what's left above the keyboard and what it covers", () => {
    expect(
      spaceAboveKeyboard({ height: 260, offsetTop: 0, scale: 1 }, PAGE_HEIGHT),
    ).toEqual({ height: 260, below: 300 })
  })

  it("counts the part Safari has already scrolled past", () => {
    expect(
      spaceAboveKeyboard({ height: 260, offsetTop: 80, scale: 1 }, PAGE_HEIGHT),
    ).toEqual({ height: 260, below: 220 })
  })

  it("takes sliding browser bars and pinch zoom for no keyboard", () => {
    expect(
      spaceAboveKeyboard({ height: 480, offsetTop: 0, scale: 1 }, PAGE_HEIGHT),
    ).toBeNull()
    expect(
      spaceAboveKeyboard({ height: 280, offsetTop: 0, scale: 2 }, PAGE_HEIGHT),
    ).toBeNull()
  })
})

describe("trackKeyboard", () => {
  const root = document.documentElement
  const scrollTo = vi.fn()
  let viewport: EventTarget & {
    height: number
    offsetTop: number
    scale: number
  }

  function change(next: Partial<typeof viewport>) {
    Object.assign(viewport, next)
    viewport.dispatchEvent(new Event("resize"))
  }

  beforeEach(() => {
    viewport = Object.assign(new EventTarget(), {
      height: PAGE_HEIGHT,
      offsetTop: 0,
      scale: 1,
    })
    vi.stubGlobal("visualViewport", viewport)
    vi.stubGlobal("innerHeight", PAGE_HEIGHT)
    vi.stubGlobal("scrollTo", scrollTo)
    trackKeyboard()
  })

  afterEach(() => {
    change({ height: PAGE_HEIGHT, offsetTop: 0, scale: 1 })
    vi.unstubAllGlobals()
    scrollTo.mockReset()
  })

  it("makes room while the keyboard is open and takes it back after", () => {
    change({ height: 260 })
    expect(root.style.getPropertyValue("--app-height")).toBe("260px")
    expect(root.style.getPropertyValue("--keyboard-inset")).toBe("300px")
    expect(root.dataset.keyboard).toBe("open")

    change({ height: PAGE_HEIGHT })
    expect(root.style.getPropertyValue("--app-height")).toBe("")
    expect(root.style.getPropertyValue("--keyboard-inset")).toBe("")
    expect(root.dataset.keyboard).toBeUndefined()
  })

  it("puts back a page left scrolled when the keyboard closes", () => {
    change({ height: PAGE_HEIGHT, offsetTop: 80 })
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it("leaves a page that's still or zoomed alone", () => {
    change({ height: PAGE_HEIGHT })
    change({ height: 280, offsetTop: 80, scale: 2 })
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
