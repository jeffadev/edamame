import { Monitor } from "lucide-react"

import { useLinger } from "@/hooks/use-linger"
import { useLive } from "@/lib/live/store"
import { closeScreen, useScreenView, watchScreen } from "@/lib/screen-view"

/** Bridges the pauses between steps, so the icon doesn't flicker. */
export const SIGNAL_LINGER_MS = 5000

/** Only there while this pea is using the screen. Tap it to look. */
export function ScreenSignal({ peaId }: { peaId: string }) {
  const isUsing = useLive((state) => state.computer?.screenUserPeaId === peaId)
  const isShown = useLinger(isUsing, SIGNAL_LINGER_MS)
  const isOpen = useScreenView((view) => view.isOpen)
  if (!isShown) {
    return null
  }
  return (
    <button
      type="button"
      aria-label="See the screen"
      aria-pressed={isOpen}
      onClick={isOpen ? closeScreen : watchScreen}
      className="absolute top-(--safe-top) right-1.5 flex size-13 animate-in items-center justify-center rounded-full text-tint outline-none fade-in focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
    >
      <Monitor className="size-6 animate-pulse" strokeWidth={2.1} />
    </button>
  )
}
