import type { ComputerStatus } from "@edamame/shared/computer"
import { cn } from "cn"
import { X } from "lucide-react"

import { TypingPeas } from "@/components/typing-peas"
import { Button } from "@/components/ui/button"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useLive } from "@/lib/live/store"
import { takeOver, useScreenView } from "@/lib/screen-view"

import { PhoneKeyboard } from "./phone-keyboard"
import { type Connection, useScreenSession } from "./use-screen-session"

const NOT_RUNNING: Record<
  Exclude<ComputerStatus["state"], "running">,
  string
> = {
  missing: "The computer isn’t set up yet.",
  building: "The computer is still being set up.",
  starting: "The computer is starting.",
  stopped: "The computer isn’t running.",
  error: "The computer isn’t running.",
}

const NOT_CONNECTED: Record<Exclude<Connection, "connected">, string> = {
  connecting: "Connecting…",
  lost: "Lost the picture. Trying again…",
}

interface LiveScreenProps {
  onClose: () => void
  onHandBack: () => void
}

/** The real screen, and one button to borrow the mouse and keyboard. */
export function LiveScreen({ onClose, onHandBack }: LiveScreenProps) {
  const state = useLive((live) => live.computer?.state ?? "stopped")
  const isRunning = state === "running"
  const { targetRef, connection, pressKey } = useScreenSession(isRunning)
  const isControlling = useScreenView((view) => view.isControlling)
  const isTouch = useMediaQuery("(pointer: coarse)")
  const isLive = isRunning && connection === "connected"

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-[calc(var(--safe-top)+3.25rem)] shrink-0 items-center gap-1 px-2 pt-(--safe-top)">
        <button
          type="button"
          aria-label="Close the screen"
          onClick={onClose}
          className="mr-auto flex size-11 items-center justify-center rounded-full text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
        >
          <X className="size-6" />
        </button>
        {isLive && isControlling && isTouch && (
          <PhoneKeyboard onKey={pressKey} />
        )}
        <Button
          variant={isControlling ? "default" : "secondary"}
          disabled={!isLive && !isControlling}
          onClick={isControlling ? onHandBack : takeOver}
          className="mr-1 h-9 px-4 text-[15px]"
        >
          {isControlling ? "Hand back" : "Take over"}
        </Button>
      </header>
      <div className="relative min-h-0 flex-1 px-2 pb-[calc(var(--safe-bottom)+0.5rem)]">
        <div
          ref={targetRef}
          className={cn(
            "size-full transition-opacity duration-300",
            !isLive && "opacity-0",
          )}
        />
        {!isLive && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-[15px] text-muted-foreground"
          >
            {isRunning && <TypingPeas />}
            {state === "running"
              ? connection !== "connected" && NOT_CONNECTED[connection]
              : NOT_RUNNING[state]}
          </div>
        )}
      </div>
    </div>
  )
}
