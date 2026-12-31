import { TAPBACKS } from "@edamame/shared/thread"
import { cn } from "cn"
import { Copy } from "lucide-react"
import { useLayoutEffect, useRef } from "react"
import { toast } from "sonner"

import { api } from "@/lib/api/client"
import { copyText } from "@/lib/copy-text"
import { putThreadItem } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

import { TextBubble } from "./bubble"
import type { PressedBubble } from "./bubble-row"

const BAR_SPACE = 76
const MENU_SPACE = 84
const EDGE = 12

interface TapbackOverlayProps {
  pressed: PressedBubble
  onClose: () => void
}

/** Keep the bubble where it was, unless the bar or menu would fall off. */
function bubbleTop(rect: DOMRect) {
  const lowest = window.innerHeight - MENU_SPACE - rect.height
  return Math.max(BAR_SPACE + EDGE, Math.min(rect.top, lowest))
}

export function TapbackOverlay({ pressed, onClose }: TapbackOverlayProps) {
  const { message, rect } = pressed
  const dialogRef = useRef<HTMLDialogElement>(null)
  // Lifting the finger that opened this lands a click on it. Only listen to
  // presses that also began here (keyboard clicks have no detail).
  const hasPressed = useRef(false)
  const isUser = message.role === "user"
  const current = message.reactions.find((reaction) => reaction.by === "user")

  useLayoutEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  function react(emoji: (typeof TAPBACKS)[number]) {
    onClose()
    void runAction(async () => {
      const item = await api().setReaction(message.id, {
        emoji: current?.emoji === emoji ? null : emoji,
      })
      putThreadItem(message.peaId, item)
    })
  }

  function copy() {
    onClose()
    void runAction(async () => {
      await copyText(message.text)
      toast("Copied")
    })
  }

  const top = bubbleTop(rect)
  const side = isUser
    ? { right: window.innerWidth - rect.right }
    : { left: rect.left }
  return (
    <dialog
      ref={dialogRef}
      aria-label="Tapback"
      onClose={onClose}
      onPointerDown={() => {
        hasPressed.current = true
      }}
      onClickCapture={(event) => {
        if (!hasPressed.current && event.detail > 0) {
          event.stopPropagation()
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none animate-in bg-background/55 text-foreground backdrop-blur-lg duration-150 fade-in backdrop:bg-transparent"
    >
      <div
        style={{ top: top - BAR_SPACE + 8, ...side }}
        className={cn(
          "absolute flex animate-bubble-in rounded-full bg-secondary p-1.5 shadow-xl",
          isUser ? "origin-bottom-right" : "origin-bottom-left",
        )}
      >
        {TAPBACKS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={`React ${emoji}`}
            aria-pressed={current?.emoji === emoji}
            onClick={() => {
              react(emoji)
            }}
            className="flex size-11 items-center justify-center rounded-full text-[23px] transition-[scale,background-color] outline-none not-aria-pressed:hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring active:scale-110 aria-pressed:bg-primary"
          >
            {emoji}
          </button>
        ))}
      </div>
      <div
        style={{
          top,
          width: rect.width,
          maxHeight: window.innerHeight - top - MENU_SPACE,
          ...side,
        }}
        className="pointer-events-none absolute overflow-hidden [clip-path:inset(0_-10px)]"
      >
        <TextBubble text={message.text} isUser={isUser} hasTail />
      </div>
      <button
        type="button"
        onClick={copy}
        style={{
          top:
            Math.min(top + rect.height, window.innerHeight - MENU_SPACE) + 12,
          ...side,
        }}
        className="absolute flex h-12 w-48 animate-bubble-in items-center justify-between rounded-2xl bg-secondary px-4 text-[17px] shadow-xl transition-colors outline-none hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring active:bg-accent"
      >
        Copy
        <Copy aria-hidden="true" className="size-5" />
      </button>
    </dialog>
  )
}
