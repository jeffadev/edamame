import type { UsageSummary } from "@edamame/shared/usage"
import { cn } from "cn"
import { useState } from "react"

import { compactNumber, estimatedCost } from "@/lib/format"

type Day = UsageSummary["daily"][number]

const DAY_NAME = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
})
const AXIS_NAME = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
})

/** "2026-12-30" is a local day: parsing it bare would read it as UTC. */
function localDay(date: string) {
  return new Date(`${date}T00:00:00`)
}

/**
 * One bar per day. Touch or arrow to a bar and the line above reads it out;
 * a hidden table carries the same numbers for screen readers.
 */
export function DailyChart({ days }: { days: Day[] }) {
  const [pickedDate, setPickedDate] = useState<string | null>(null)
  const last = days.at(-1)
  const first = days[0]
  const picked = days.find((day) => day.date === pickedDate) ?? last
  const most = Math.max(1, ...days.map((day) => day.totals.totalTokens))
  if (!first || !last || !picked) {
    return null
  }
  return (
    <div className="p-4">
      <p className="flex items-baseline gap-2 text-[15px]">
        <span className="text-muted-foreground">
          {DAY_NAME.format(localDay(picked.date))}
        </span>
        <span className="ml-auto font-semibold tabular-nums">
          {compactNumber(picked.totals.totalTokens)}
        </span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          est. {estimatedCost(picked.totals.estCostUsd)}
        </span>
      </p>
      <div
        aria-hidden="true"
        onPointerLeave={() => {
          setPickedDate(null)
        }}
        className="mt-3 flex h-32 touch-pan-y items-stretch border-b"
      >
        {days.map((day) => (
          <div
            key={day.date}
            onPointerEnter={() => {
              setPickedDate(day.date)
            }}
            onPointerDown={() => {
              setPickedDate(day.date)
            }}
            className="flex flex-1 items-end justify-center px-px"
          >
            <div
              style={{
                height: `${String((day.totals.totalTokens / most) * 100)}%`,
              }}
              className={cn(
                "w-full max-w-7 rounded-t-sm transition-colors",
                day.totals.totalTokens > 0 && "min-h-0.5",
                day.date === picked.date ? "bg-tint" : "bg-leaf/70",
              )}
            />
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 flex justify-between text-[11px] text-muted-foreground"
      >
        <span>{AXIS_NAME.format(localDay(first.date))}</span>
        <span>{AXIS_NAME.format(localDay(last.date))}</span>
      </div>
      <table className="sr-only">
        <caption>Tokens by day</caption>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <th scope="row">{day.date}</th>
              <td>{day.totals.totalTokens.toLocaleString()} tokens</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
