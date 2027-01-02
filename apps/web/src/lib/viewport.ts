/** Smaller changes are browser bars sliding, not a keyboard. */
const KEYBOARD_MIN_HEIGHT = 120

type VisibleArea = Pick<VisualViewport, "height" | "offsetTop" | "scale">

function isPinchZoomed({ scale }: VisibleArea) {
  return scale > 1.01
}

/** What the keyboard leaves of the page, or null while there is none. */
export function spaceAboveKeyboard(visible: VisibleArea, pageHeight: number) {
  const covered = pageHeight - visible.height
  if (covered <= KEYBOARD_MIN_HEIGHT || isPinchZoomed(visible)) {
    return null
  }
  return {
    height: visible.height,
    // Safari may have slid the visible part down, which leaves less below it.
    below: Math.max(0, covered - visible.offsetTop),
  }
}

/**
 * iOS keeps the page full height and slides the keyboard over it. Following
 * the visual viewport keeps the composer and the sheets on top of the keyboard.
 */
export function trackKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) {
    return
  }
  const update = () => {
    const root = document.documentElement
    // During the resize iOS can report only the space above the keyboard as
    // innerHeight. The root still measures the full page the chat sits in.
    const space = spaceAboveKeyboard(viewport, root.clientHeight)
    if (space) {
      root.style.setProperty("--app-height", `${String(space.height)}px`)
      root.style.setProperty("--keyboard-inset", `${String(space.below)}px`)
      root.dataset.keyboard = "open"
    } else {
      root.style.removeProperty("--app-height")
      root.style.removeProperty("--keyboard-inset")
      delete root.dataset.keyboard
    }
    // Safari scrolls the page to reveal the field; we've made room instead. It
    // can stay scrolled once the keyboard is gone, and then taps land beside
    // what they're aimed at.
    const isMoved = window.scrollY !== 0 || viewport.offsetTop > 0
    if (space || (isMoved && !isPinchZoomed(viewport))) {
      window.scrollTo(0, 0)
    }
  }
  viewport.addEventListener("resize", update)
  viewport.addEventListener("scroll", update)
}
