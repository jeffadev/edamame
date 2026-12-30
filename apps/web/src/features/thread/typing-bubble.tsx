import type { Pea } from "@edamame/shared/peas"

import { TypingPeas } from "@/components/typing-peas"
import { busyText } from "@/lib/pea-status"

import { BubbleShape } from "./bubble"

/** Statuses the three peas already say on their own. */
const SELF_EVIDENT = ["typing", "thinking"]

interface TypingBubbleProps {
  pea: Pea
  hasCaption: boolean
}

export function TypingBubble({ pea, hasCaption }: TypingBubbleProps) {
  const text = busyText(pea)
  if (text === null) {
    return null
  }
  const isSelfEvident = SELF_EVIDENT.includes(text)
  return (
    <div
      role="status"
      aria-label={`${pea.name} is ${text}`}
      className="mt-2.5 flex origin-bottom-left animate-bubble-in items-center gap-3 px-4"
    >
      <BubbleShape isUser={false} hasTail className="flex items-center">
        <TypingPeas className="px-0.5" />
      </BubbleShape>
      {hasCaption && !isSelfEvident && (
        <span className="min-w-0 truncate text-[13px] text-muted-foreground">
          {text}
        </span>
      )}
    </div>
  )
}
