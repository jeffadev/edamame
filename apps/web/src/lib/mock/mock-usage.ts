import type { Pea } from "@edamame/shared/peas"
import type {
  UsagePeriod,
  UsageSummary,
  UsageTotals,
} from "@edamame/shared/usage"

import { DAY } from "./seed-peas"

const PERIOD_DAYS: Record<UsagePeriod, number> = {
  today: 1,
  "7d": 7,
  "30d": 30,
  all: 41,
}
const DAY_SHAPE = [0.7, 1, 0.45, 1.25, 0.9, 0.2, 0.6, 1.5, 0.8, 0.35]
const PEA_WEIGHTS = [1, 0.62, 0.48, 0.3, 0.17, 0.09]
const KIND_SHARES = [
  { kind: "chat", share: 0.66 },
  { kind: "routine", share: 0.22 },
  { kind: "memory", share: 0.11 },
  { kind: "naming", share: 0.01 },
] as const
const TOKENS_PER_DAY = 210_000
const USD_PER_TOKEN = 0.000_001_9

function totalsFor(tokens: number): UsageTotals {
  const inputTokens = Math.round(tokens * 0.06)
  const outputTokens = Math.round(tokens * 0.05)
  const cacheWriteTokens = Math.round(tokens * 0.09)
  const cacheReadTokens = Math.round(tokens * 0.8)
  return {
    requests: Math.ceil(tokens / 14_000),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens:
      inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
    estCostUsd: tokens * USD_PER_TOKEN,
  }
}

function dayTokens(daysBack: number) {
  return (DAY_SHAPE[daysBack % DAY_SHAPE.length] ?? 1) * TOKENS_PER_DAY
}

function isoDay(at: number) {
  const date = new Date(at)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  return `${String(date.getFullYear())}-${month}-${String(date.getDate()).padStart(2, "0")}`
}

export function mockUsage(
  peas: Pea[],
  period: UsagePeriod,
  peaId?: string,
): UsageSummary {
  const days = PERIOD_DAYS[period]
  const share = (index: number) => PEA_WEIGHTS[index] ?? 0.02
  const all = peas.reduce((sum, _pea, index) => sum + share(index), 0)
  const own = peas.findIndex((pea) => pea.id === peaId)
  const scale = peaId === undefined ? 1 : share(own) / all
  const daily = Array.from({ length: days }, (_, index) => {
    const daysBack = days - 1 - index
    return {
      date: isoDay(Date.now() - daysBack * DAY),
      totals: totalsFor(dayTokens(daysBack) * scale),
    }
  })
  const tokens = daily.reduce((sum, day) => sum + day.totals.totalTokens, 0)
  const byPea = peas
    .map((pea, index) => ({
      peaId: pea.id,
      name: pea.name,
      hue: pea.hue,
      totals: totalsFor((tokens * share(index)) / all),
    }))
    .filter((row) => peaId === undefined || row.peaId === peaId)
    .sort((a, b) => b.totals.totalTokens - a.totals.totalTokens)
  return {
    period,
    peaId: peaId ?? null,
    totals: totalsFor(tokens),
    byPea,
    byModel: [
      { model: "claude-opus-5-6", totals: totalsFor(tokens * 0.76) },
      { model: "claude-sonnet-5-6", totals: totalsFor(tokens * 0.18) },
      { model: "claude-haiku-5-5", totals: totalsFor(tokens * 0.06) },
    ],
    byKind: KIND_SHARES.map(({ kind, share: part }) => ({
      kind,
      totals: totalsFor(tokens * part),
    })),
    daily,
  }
}
