import type {
  UsagePeriod,
  UsageSummary,
  UsageTotals,
} from "@edamame/shared/usage"

import { addDays, localDate, startOfDate } from "../../lib/time"

const PERIOD_DAYS = { today: 1, "7d": 7, "30d": 30 } as const

/** Requests with the same pea, model, kind and quarter hour, added up. */
export interface UsageBucket extends Omit<UsageTotals, "totalTokens"> {
  peaId: string
  model: string
  kind: UsageSummary["byKind"][number]["kind"]
  bucketAt: number
}

/** When a period starts: local midnight, or null for all time. */
export function periodStart(
  period: UsagePeriod,
  now: number,
  timezone: string,
) {
  if (period === "all") {
    return null
  }
  const first = addDays(localDate(now, timezone), 1 - PERIOD_DAYS[period])
  return startOfDate(first, timezone)
}

function emptyTotals(): UsageTotals {
  return {
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    estCostUsd: 0,
  }
}

function addTo(totals: UsageTotals, bucket: UsageBucket) {
  totals.requests += bucket.requests
  totals.inputTokens += bucket.inputTokens
  totals.outputTokens += bucket.outputTokens
  totals.cacheReadTokens += bucket.cacheReadTokens
  totals.cacheWriteTokens += bucket.cacheWriteTokens
  totals.totalTokens +=
    bucket.inputTokens +
    bucket.outputTokens +
    bucket.cacheReadTokens +
    bucket.cacheWriteTokens
  totals.estCostUsd += bucket.estCostUsd
}

function groupBy<Key extends string>(
  buckets: UsageBucket[],
  keyOf: (bucket: UsageBucket) => Key,
) {
  const groups = new Map<Key, UsageTotals>()
  for (const bucket of buckets) {
    const key = keyOf(bucket)
    const totals = groups.get(key) ?? emptyTotals()
    addTo(totals, bucket)
    groups.set(key, totals)
  }
  return [...groups].sort(([, a], [, b]) => b.totalTokens - a.totalTokens)
}

function daily(
  buckets: UsageBucket[],
  first: string,
  last: string,
  tz: string,
) {
  const byDate = new Map(
    groupBy(buckets, (bucket) => localDate(bucket.bucketAt, tz)),
  )
  const days: UsageSummary["daily"] = []
  for (let date = first; date <= last; date = addDays(date, 1)) {
    days.push({ date, totals: byDate.get(date) ?? emptyTotals() })
  }
  return days
}

export interface SummaryInput {
  period: UsagePeriod
  peaId: string | null
  now: number
  timezone: string
  buckets: UsageBucket[]
  /** Latest known name and hue per pea, deleted ones included. */
  identities: Map<string, { name: string; hue: number }>
}

export function summarizeUsage(input: SummaryInput): UsageSummary {
  const { buckets, timezone, now, period } = input
  const totals = emptyTotals()
  let earliest = now
  for (const bucket of buckets) {
    addTo(totals, bucket)
    earliest = Math.min(earliest, bucket.bucketAt)
  }
  const start = periodStart(period, now, timezone) ?? earliest
  return {
    period,
    peaId: input.peaId,
    totals,
    byPea: groupBy(buckets, (bucket) => bucket.peaId).map(([peaId, sums]) => ({
      peaId,
      name: input.identities.get(peaId)?.name ?? "",
      hue: input.identities.get(peaId)?.hue ?? 0,
      totals: sums,
    })),
    byModel: groupBy(buckets, (bucket) => bucket.model).map(
      ([model, sums]) => ({ model, totals: sums }),
    ),
    byKind: groupBy(buckets, (bucket) => bucket.kind).map(([kind, sums]) => ({
      kind,
      totals: sums,
    })),
    daily: daily(
      buckets,
      localDate(start, timezone),
      localDate(now, timezone),
      timezone,
    ),
  }
}
