import { type MouseEvent, type PointerEvent, useEffect, useRef } from "react"

const LONG_PRESS_MS = 420
const MOVE_TOLERANCE = 10

/** Long-press on touch, double-tap or double-click anywhere, Enter on a key. */
export function usePress(onPress: (element: HTMLElement) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const start = useRef({ x: 0, y: 0 })

  function cancel() {
    clearTimeout(timer.current)
  }

  useEffect(() => cancel, [])

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      cancel()
      if (event.pointerType === "mouse") {
        return
      }
      const element = event.currentTarget
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = setTimeout(() => {
        onPress(element)
      }, LONG_PRESS_MS)
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const moved = Math.hypot(
        event.clientX - start.current.x,
        event.clientY - start.current.y,
      )
      if (moved > MOVE_TOLERANCE) {
        cancel()
      }
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onDoubleClick: (event: MouseEvent<HTMLElement>) => {
      onPress(event.currentTarget)
    },
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      // Android fires this on long-press: we've got it covered.
      if (window.matchMedia("(pointer: coarse)").matches) {
        event.preventDefault()
      }
    },
  }
}
