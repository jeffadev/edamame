import type { UsageSummary } from "@edamame/shared/usage"

import { PeaAvatar } from "@/components/pea/pea-avatar"
import { compactNumber, estimatedCost } from "@/lib/format"
import { useLive } from "@/lib/live/store"

export function PeaBars({ rows }: { rows: UsageSummary["byPea"] }) {
  const peas = useLive((state) => state.peas)
  const most = Math.max(1, ...rows.map((row) => row.totals.totalTokens))
  return (
    <ul className="space-y-4 p-4">
      {rows.map((row) => {
        const pea = peas[row.peaId]
        return (
          <li key={row.peaId} className="flex items-center gap-3">
            <PeaAvatar
              // A composted pea's seed is gone, so its id draws a stand-in.
              seed={pea?.avatarSeed ?? row.peaId}
              hue={row.hue}
              className="size-9"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2 text-[15px]">
                <span className="min-w-0 truncate">
                  {pea?.name ?? row.name}
                  {!pea && (
                    <span className="text-muted-foreground"> (composted)</span>
                  )}
                </span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {compactNumber(row.totals.totalTokens)}
                </span>
                <span className="w-20 shrink-0 text-right text-[13px] text-muted-foreground tabular-nums">
                  est. {estimatedCost(row.totals.estCostUsd)}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden">
                <div
                  // Slides out from the left: moving is smoother than resizing.
                  style={{
                    transform: `translateX(max(${String((row.totals.totalTokens / most) * 100 - 100)}%, 4px - 100%))`,
                  }}
                  className="h-full rounded-r-full bg-leaf transition-transform duration-300"
                />
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
