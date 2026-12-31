import { Monitor } from "lucide-react"

import { IconButton } from "@/components/icon-button"
import { useLinger } from "@/hooks/use-linger"
import { useLive } from "@/lib/live/store"
import { closeScreen, useScreenView, watchScreen } from "@/lib/screen-view"

/** Bridges the pauses between steps, so the icon doesn't flicker. */
export const SIGNAL_LINGER_MS = 5000

/** Only there while this pea is using the screen. Tap it to look. */
export function ScreenSignal({ peaId }: { peaId: string }) {
  const isUsing = useLive(
    (state) => state.computer?.screenUserPeaIds.includes(peaId) ?? false,
  )
  const isShown = useLinger(isUsing, SIGNAL_LINGER_MS)
  // Open on another pea's window, a tap turns to this one's.
  const isOpen = useScreenView((view) => view.isOpen && view.peaId === peaId)
  if (!isShown) {
    return null
  }
  return (
    <IconButton
      label="See the screen"
      hint={isOpen ? "Hide the screen" : "See the screen"}
      aria-pressed={isOpen}
      onClick={() => {
        if (isOpen) {
          closeScreen()
        } else {
          watchScreen(peaId)
        }
      }}
      className="absolute top-(--safe-top) right-1.5 size-13 animate-in fade-in"
    >
      <Monitor className="size-6 animate-pulse" />
    </IconButton>
  )
}
