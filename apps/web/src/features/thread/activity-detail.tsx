import { type Activity, peaExchange } from "@edamame/shared/thread"
import { cn } from "cn"

import { clockTime, durationText } from "@/lib/time"

import { ActivityIcon } from "./activity-icon"
import { ActivityTitle } from "./activity-line"
import { inputText } from "./activity-text"
import { PeaTalk } from "./pea-talk"
import { ShotButton } from "./shot-button"

interface ActivityDetailProps {
  activity: Activity
  onView: (activityId: string) => void
}

export function ActivityDetail({ activity, onView }: ActivityDetailProps) {
  return (
    <>
      <div className="flex items-start gap-3">
        <ActivityIcon
          activity={activity}
          className="mt-0.5 size-5 shrink-0 text-tint"
        />
        <StepHeading activity={activity} />
      </div>
      <ShotButton activity={activity} onView={onView} className="mt-3" />
      <StepText activity={activity} />
    </>
  )
}

function timing(activity: Activity) {
  const at = clockTime(activity.startedAt)
  return activity.endedAt === null
    ? `${at} · still going`
    : `${at} · took ${durationText(activity.endedAt - activity.startedAt)}`
}

export function StepHeading({ activity }: { activity: Activity }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[15px] font-medium wrap-break-word first-letter:uppercase">
        <ActivityTitle title={activity.title} />
      </p>
      <p className="text-[13px] text-muted-foreground">
        {timing(activity)}
        {activity.status === "error" && (
          <span className="text-destructive"> · didn’t work</span>
        )}
      </p>
    </div>
  )
}

/** What went in and what came out. */
export function StepText({ activity }: { activity: Activity }) {
  const exchange = peaExchange(activity)
  if (exchange) {
    return <PeaTalk activity={activity} exchange={exchange} />
  }
  const input = inputText(activity.input)
  return (
    <>
      {input !== "" && <CodeBlock text={input} />}
      {activity.outputPreview !== null && activity.outputPreview !== "" && (
        <CodeBlock text={activity.outputPreview} isOutput />
      )}
    </>
  )
}

function CodeBlock({ text, isOutput }: { text: string; isOutput?: boolean }) {
  return (
    <pre
      className={cn(
        "mt-3 max-h-80 overflow-auto overscroll-contain rounded-xl bg-terminal p-3 font-mono text-[12.5px] leading-relaxed wrap-anywhere whitespace-pre-wrap select-text",
        isOutput && "mt-1.5 text-muted-foreground",
      )}
    >
      {text}
    </pre>
  )
}
