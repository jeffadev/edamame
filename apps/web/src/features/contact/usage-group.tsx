import type { UsagePeriod } from "@edamame/shared/usage"
import { useQueries } from "@tanstack/react-query"

import { Group } from "@/components/grouped-list"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api/client"
import { compactNumber, estimatedCost } from "@/lib/format"
import { QUERY_KEYS } from "@/lib/query-keys"

const PERIODS: { period: UsagePeriod; label: string }[] = [
  { period: "today", label: "Today" },
  { period: "7d", label: "7 days" },
  { period: "all", label: "All time" },
]

export function UsageGroup({ peaId }: { peaId: string }) {
  const results = useQueries({
    queries: PERIODS.map(({ period }) => ({
      queryKey: QUERY_KEYS.usageFor(period, peaId),
      queryFn: () => api().usage(period, peaId),
    })),
  })
  return (
    <Group
      title="Usage"
      footer="Tokens, with an estimated cost at list prices. A subscription isn’t billed per token."
    >
      <dl className="grid grid-cols-3 py-3 text-center">
        {PERIODS.map(({ period, label }, index) => {
          const result = results[index]
          const totals = result?.data?.totals
          return (
            <div key={period} className="flex flex-col items-center">
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 flex flex-col items-center">
                {totals ? (
                  <>
                    <span className="text-[20px] font-semibold tabular-nums">
                      {compactNumber(totals.totalTokens)}
                    </span>
                    <span className="text-[13px] text-muted-foreground tabular-nums">
                      est. {estimatedCost(totals.estCostUsd)}
                    </span>
                  </>
                ) : result?.isError ? (
                  <span className="py-3 text-[13px] text-muted-foreground">
                    Couldn’t load
                  </span>
                ) : (
                  <Skeleton className="my-1.5 h-9 w-16" />
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </Group>
  )
}
