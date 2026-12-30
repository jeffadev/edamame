import { cn } from "cn"
import type { ReactNode } from "react"

import { isBigEmoji } from "./big-emoji"
import { BubbleMarkdown } from "./bubble-markdown"

interface BubbleShapeProps {
  isUser: boolean
  hasTail: boolean
  children: ReactNode
  className?: string
}

/** The coloured shape: round everywhere, with a tail on the last of a group. */
export function BubbleShape({
  isUser,
  hasTail,
  children,
  className,
}: BubbleShapeProps) {
  return (
    <div
      className={cn(
        "relative min-h-9 min-w-10 rounded-bubble px-3.5 py-[7px] text-[17px] leading-[22px]",
        isUser
          ? "bg-primary text-primary-foreground"
          : "bg-bubble text-bubble-foreground",
        className,
      )}
    >
      {hasTail && (
        <svg
          aria-hidden="true"
          viewBox="0 0 18 20"
          className={cn(
            "absolute bottom-0 h-5 w-4.5",
            isUser
              ? "-right-[6px] fill-primary"
              : "-left-[6px] -scale-x-100 fill-bubble",
          )}
        >
          <path d="M12 0v4c0 7 1.5 12 6 15.4c-5 1.2-10-.4-13.5-4.4L0 5z" />
        </svg>
      )}
      <div className="relative">{children}</div>
    </div>
  )
}

interface TextBubbleProps {
  text: string
  isUser: boolean
  hasTail: boolean
}

export function TextBubble({ text, isUser, hasTail }: TextBubbleProps) {
  if (isBigEmoji(text)) {
    return <div className="px-1 text-[46px] leading-tight">{text}</div>
  }
  return (
    <BubbleShape isUser={isUser} hasTail={hasTail}>
      <BubbleMarkdown text={text} isUser={isUser} />
    </BubbleShape>
  )
}
