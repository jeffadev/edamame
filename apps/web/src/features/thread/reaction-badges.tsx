import type { Reaction } from "@edamame/shared/thread"
import { cn } from "cn"

interface ReactionBadgesProps {
  reactions: Reaction[]
  /** Whether the bubble underneath is the user's. */
  isUser: boolean
}

/** Tapbacks sit on the bubble's inner top corner, like little thoughts. */
export function ReactionBadges({ reactions, isUser }: ReactionBadgesProps) {
  if (reactions.length === 0) {
    return null
  }
  return (
    <span
      className={cn(
        "absolute -top-5 flex",
        isUser ? "-left-4 flex-row-reverse" : "-right-4",
      )}
    >
      {reactions.map((reaction) => (
        <span
          key={reaction.by}
          aria-label={`${reaction.by === "user" ? "You" : "Pea"} reacted ${reaction.emoji}`}
          role="img"
          className={cn(
            "flex size-7.5 animate-bubble-in items-center justify-center rounded-full border-2 border-background text-[15px] leading-none not-first:-ml-2",
            reaction.by === "user" ? "bg-primary" : "bg-bubble-muted",
          )}
        >
          {reaction.emoji}
        </span>
      ))}
    </span>
  )
}
