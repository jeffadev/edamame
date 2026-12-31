import { cn } from "cn"
import { SmilePlus } from "lucide-react"

import { IconButton } from "@/components/icon-button"

interface ReactButtonProps {
  /** Whether the bubble it sits beside is the user's. */
  isUser: boolean
  hasReactions: boolean
  onClick: () => void
}

/**
 * For a mouse, which has no long-press: comes up beside the bubble it is on.
 * Not a tab stop, because the bubble is one and Enter does the same.
 */
export function ReactButton({
  isUser,
  hasReactions,
  onClick,
}: ReactButtonProps) {
  return (
    <IconButton
      label="React or copy"
      hintSide="top"
      tabIndex={-1}
      // Leaves the focus alone, or closing the menu would bring it back here.
      onPointerDown={(event) => {
        event.preventDefault()
      }}
      onClick={onClick}
      className={cn(
        "absolute bottom-0.5 size-8 text-muted-foreground opacity-0 group-hover/bubble:opacity-100 pointer-coarse:hidden",
        "not-disabled:hover:bg-secondary not-disabled:hover:text-foreground",
        // Bridges the gap, so the mouse can cross to it.
        "after:absolute after:-inset-x-2 after:inset-y-0",
        isUser ? "right-full mr-2" : "left-full ml-2",
        // Further out, clear of the reactions on the corner.
        hasReactions && ["after:-inset-x-5", isUser ? "mr-5" : "ml-5"],
      )}
    >
      <SmilePlus aria-hidden="true" className="size-4.5" />
    </IconButton>
  )
}
