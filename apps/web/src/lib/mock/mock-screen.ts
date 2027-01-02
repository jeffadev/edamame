import type { OpenScreen } from "@/lib/api/screen-session"

const CONNECT_MS = 700
const FRAME_MS = 200

/** A stand-in for the live screen: whatever the demo's pea looked at last. */
export function mockScreen(currentPicture: () => string): OpenScreen {
  return (target, _peaId, { onConnect }) => {
    const picture = document.createElement("img")
    picture.alt = ""
    picture.draggable = false
    picture.className = "size-full object-contain"
    picture.src = currentPicture()
    target.append(picture)
    const connecting = setTimeout(onConnect, CONNECT_MS)
    const frames = setInterval(() => {
      const next = currentPicture()
      if (picture.src !== next) {
        picture.src = next
      }
    }, FRAME_MS)
    return {
      setControl: (isControlling) => {
        picture.style.cursor = isControlling ? "default" : ""
      },
      focus: () => undefined,
      pressKey: () => undefined,
      close: () => {
        clearTimeout(connecting)
        clearInterval(frames)
        picture.remove()
      },
    }
  }
}
