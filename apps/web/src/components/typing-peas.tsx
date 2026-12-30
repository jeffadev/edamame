import { cn } from "cn"

const PEAS = [
  "[animation-delay:0ms]",
  "[animation-delay:140ms]",
  "[animation-delay:280ms]",
]

/** Three bouncing peas: typing, loading, anything in progress. */
export function TypingPeas({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex items-center gap-1", className)}
    >
      {PEAS.map((delay) => (
        <span
          key={delay}
          className={cn(
            "relative size-2.5 animate-pea-bounce rounded-full bg-leaf",
            "after:absolute after:top-0.5 after:left-0.5 after:size-1 after:rounded-full after:bg-white/50",
            delay,
          )}
        />
      ))}
    </span>
  )
}
