import type { UsageTotals } from "@edamame/shared/usage"

import { compactNumber } from "@/lib/format"

interface ShareRowsProps {
  rows: { key: string; label: string; totals: UsageTotals }[]
}

function shareText(tokens: number, all: number) {
  const percent = all === 0 ? 0 : (tokens / all) * 100
  return percent > 0 && percent < 1
    ? "under 1%"
    : `${String(Math.round(percent))}%`
}

export function ShareRows({ rows }: ShareRowsProps) {
  const all = rows.reduce((sum, row) => sum + row.totals.totalTokens, 0)
  return rows
    .filter((row) => row.totals.requests > 0)
    .map((row) => (
      <div
        key={row.key}
        className="flex min-h-12 items-center gap-3 px-4 text-[17px]"
      >
        <span className="min-w-0 flex-1 truncate">{row.label}</span>
        <span className="text-[15px] text-muted-foreground tabular-nums">
          {compactNumber(row.totals.totalTokens)}
        </span>
        <span className="w-18 text-right tabular-nums">
          {shareText(row.totals.totalTokens, all)}
        </span>
      </div>
    ))
}
