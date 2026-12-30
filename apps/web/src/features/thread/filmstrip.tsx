import type { Activity } from "@edamame/shared/thread"
import { cn } from "cn"

import { StepHeading, StepText } from "./activity-detail"
import { ShotButton } from "./shot-button"

interface FilmstripProps {
  steps: Activity[]
  onView: (activityId: string) => void
}

/** Screen steps side by side, in the order they happened. */
export function Filmstrip({ steps, onView }: FilmstripProps) {
  return (
    <ol
      data-base-ui-swipe-ignore=""
      className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-4"
    >
      {steps.map((step, index) => (
        <li key={step.id} className="w-[82%] shrink-0 snap-start">
          {step.imageUrl === null ? (
            <NoShot isRunning={step.status === "running"} />
          ) : (
            <ShotButton activity={step} onView={onView} />
          )}
          <div className="mt-2.5 flex items-start gap-2.5">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <StepHeading activity={step} />
          </div>
          <StepText activity={step} />
        </li>
      ))}
    </ol>
  )
}

function NoShot({ isRunning }: { isRunning: boolean }) {
  return (
    <div
      className={cn(
        "flex aspect-[16/10] items-center justify-center rounded-xl bg-terminal text-[13px] text-muted-foreground",
        isRunning && "animate-pulse",
      )}
    >
      {isRunning ? "Working…" : "No picture of this one"}
    </div>
  )
}
