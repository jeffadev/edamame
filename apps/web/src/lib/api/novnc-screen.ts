import { API } from "@edamame/shared/routes"
import RFB from "@novnc/novnc"

import type { ScreenHandlers, ScreenSession } from "./screen-session"

function screenUrl() {
  const url = new URL(API.computerScreen, window.location.href)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  return url.href
}

export function openNovncScreen(
  target: HTMLElement,
  { onConnect, onLost }: ScreenHandlers,
): ScreenSession {
  const rfb = new RFB(target, screenUrl())
  let isClosed = false
  // On a touchscreen the canvas would steal focus and close the keyboard.
  const hasMouse = window.matchMedia("(pointer: fine)").matches
  rfb.viewOnly = true
  rfb.scaleViewport = true
  rfb.focusOnClick = hasMouse
  rfb.background = "transparent"
  rfb.addEventListener("connect", onConnect)
  rfb.addEventListener("disconnect", () => {
    if (!isClosed) {
      isClosed = true
      onLost()
    }
  })
  return {
    setControl(isControlling) {
      rfb.viewOnly = !isControlling
      if (isControlling && hasMouse) {
        rfb.focus({ preventScroll: true })
      } else {
        rfb.blur()
      }
    },
    pressKey(keysym) {
      rfb.sendKey(keysym, null)
    },
    close() {
      if (!isClosed) {
        isClosed = true
        rfb.disconnect()
      }
    },
  }
}
