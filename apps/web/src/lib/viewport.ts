/** Smaller changes are browser bars sliding, not a keyboard. */
const KEYBOARD_MIN_HEIGHT = 120

/**
 * iOS keeps the page full height and slides the keyboard over it. Following
 * the visual viewport keeps the composer sitting on top of the keyboard.
 */
export function trackKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) {
    return
  }
  const update = () => {
    const root = document.documentElement
    const covered = window.innerHeight - viewport.height
    const isPinchZoomed = viewport.scale > 1.01
    if (covered > KEYBOARD_MIN_HEIGHT && !isPinchZoomed) {
      root.style.setProperty("--app-height", `${String(viewport.height)}px`)
      root.dataset.keyboard = "open"
      // Safari scrolls the page to reveal the field; we've made room instead.
      window.scrollTo(0, 0)
    } else {
      root.style.removeProperty("--app-height")
      delete root.dataset.keyboard
    }
  }
  viewport.addEventListener("resize", update)
  viewport.addEventListener("scroll", update)
}
