import type { Message } from "@edamame/shared/thread"
import { cn } from "cn"
import { CircleAlert } from "lucide-react"
import { memo, useRef, useState } from "react"

import { retryMessage } from "@/lib/live/actions"
import type { OutboxEntry } from "@/lib/live/outbox"

import { TextBubble } from "./bubble"
import { BubbleAttachments } from "./bubble-attachments"
import { FindCards } from "./find-cards"
import { ReactButton } from "./react-button"
import { ReactionBadges } from "./reaction-badges"
import type { BubbleRow as BubbleRowData } from "./thread-rows"
import { usePress } from "./use-press"

export interface PressedBubble {
  message: Message
  rect: DOMRect
}

interface BubbleRowProps extends Pick<
  BubbleRowData,
  "message" | "seq" | "outbox" | "isFirst" | "isLast" | "isDelivered"
> {
  isHighlighted: boolean
  onPress: (pressed: PressedBubble) => void
}

/**
 * Props are flat on purpose: rows are rebuilt on every streamed word, and memo
 * then redraws only the bubble that changed.
 */
export const BubbleRow = memo(function BubbleRow({
  message,
  seq,
  outbox,
  isFirst,
  isLast,
  isDelivered,
  isHighlighted,
  onPress,
}: BubbleRowProps) {
  const isUser = message.role === "user"
  const hasReactions = message.reactions.length > 0
  // History appears in place; only what's new on screen pops in.
  const [isNew] = useState(outbox !== null || message.status === "streaming")
  const bubbleRef = useRef<HTMLDivElement>(null)
  const press = usePress(open)

  function open() {
    // Until it's sent, there is nothing to react to.
    if (outbox === null && bubbleRef.current) {
      onPress({ message, rect: bubbleRef.current.getBoundingClientRect() })
    }
  }

  if (message.finds) {
    return (
      <div
        data-seq={seq ?? undefined}
        className={cn(
          "mb-1.5",
          isFirst ? "mt-2.5" : "mt-1.5",
          isHighlighted && "animate-flash",
        )}
      >
        <FindCards finds={message.finds} />
      </div>
    )
  }

  return (
    <div
      data-seq={seq ?? undefined}
      className={cn(
        "flex flex-col px-4",
        isUser ? "items-end" : "items-start",
        isFirst ? "mt-2.5" : "mt-0.5",
        hasReactions && "mt-5",
        isHighlighted && "animate-flash",
      )}
    >
      <div
        className={cn(
          "flex max-w-[78%] flex-col gap-0.5 wide:max-w-[65%]",
          isUser ? "items-end" : "items-start",
          isNew && "animate-bubble-in",
          isNew && (isUser ? "origin-bottom-right" : "origin-bottom-left"),
        )}
      >
        {message.attachments.length > 0 && (
          <BubbleAttachments attachments={message.attachments} />
        )}
        {message.text.trim() !== "" && (
          <div
            {...press}
            ref={bubbleRef}
            role="group"
            tabIndex={0}
            aria-label={
              isUser ? "You said. Enter to react" : "Pea said. Enter to react"
            }
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                event.target === event.currentTarget
              ) {
                open()
              }
            }}
            className="group/bubble relative max-w-full rounded-bubble outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]"
          >
            <TextBubble text={message.text} isUser={isUser} hasTail={isLast} />
            <ReactionBadges reactions={message.reactions} isUser={isUser} />
            {outbox === null && (
              <ReactButton
                isUser={isUser}
                hasReactions={hasReactions}
                onClick={open}
              />
            )}
          </div>
        )}
      </div>
      <BubbleFootnote
        message={message}
        outbox={outbox}
        isDelivered={isDelivered}
      />
    </div>
  )
})

interface BubbleFootnoteProps {
  message: Message
  outbox: OutboxEntry | null
  isDelivered: boolean
}

const FOOTNOTE_CLASS =
  "px-1.5 pt-1 text-[11px] font-medium text-muted-foreground"

function BubbleFootnote({ message, outbox, isDelivered }: BubbleFootnoteProps) {
  if (outbox?.status === "failed") {
    return (
      <button
        type="button"
        onClick={() => void retryMessage(message.peaId, outbox)}
        className="-mb-2 flex h-11 items-center gap-1.5 rounded-lg px-1 text-[13px] text-destructive underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
      >
        <CircleAlert aria-hidden="true" className="size-4" />
        Not delivered. Tap to try again
      </button>
    )
  }
  if (message.status === "stopped") {
    return <p className={FOOTNOTE_CLASS}>Stopped</p>
  }
  if (message.status === "error") {
    return <p className={FOOTNOTE_CLASS}>Got cut off</p>
  }
  return isDelivered ? <p className={FOOTNOTE_CLASS}>Delivered</p> : null
}
