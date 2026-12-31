import type { Activity } from "@edamame/shared/thread"
import { cn } from "cn"
import { ChevronRight } from "lucide-react"

import { ActivityIcon } from "./activity-icon"
import { isPeaTalk } from "./activity-steps"
import { activitiesTitle, titleParts } from "./activity-text"

interface ActivityLineProps {
  activities: Activity[]
  /** What a running step is doing, e.g. "running npm test". */
  runningText: string | null
  onOpen: () => void
}

/** One quiet line for a run of tool calls. Tap it for the details. */
export function ActivityLine({
  activities,
  runningText,
  onOpen,
}: ActivityLineProps) {
  const isRunning = activities.some((item) => item.status === "running")
  const latest = activities.at(-1)
  // The line starts with who it talked to, so the icon goes with that.
  const shown = isRunning ? latest : (activities.findLast(isPeaTalk) ?? latest)
  return (
    <div className="px-4">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "relative mt-2 -mb-0.5 flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1 pl-2 text-[13px] text-muted-foreground transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:opacity-60",
          isRunning && "animate-pulse",
        )}
      >
        {shown && (
          <ActivityIcon
            activity={shown}
            className={cn(
              "size-3.5 shrink-0",
              shown.status === "error" && "text-warning",
            )}
          />
        )}
        <span className="truncate">
          {isRunning && runningText !== null ? (
            runningText
          ) : (
            <ActivityTitle title={activitiesTitle(activities)} />
          )}
          {isRunning && "…"}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 shrink-0 opacity-60"
        />
      </button>
    </div>
  )
}

export function ActivityTitle({ title }: { title: string }) {
  return titleParts(title).map((part, index) =>
    part.isCode ? (
      <code key={index} className="font-mono text-[0.92em]">
        {part.text}
      </code>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  )
}
