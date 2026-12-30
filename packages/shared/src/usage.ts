import { z } from "zod"

export const USAGE_PERIODS = ["today", "7d", "30d", "all"] as const
export const usagePeriodSchema = z.enum(USAGE_PERIODS)
export type UsagePeriod = z.infer<typeof usagePeriodSchema>

/** Why the tokens were spent. */
export const USAGE_KINDS = [
  "chat",
  "routine",
  "memory",
  "naming",
  "other",
] as const

export const usageTotalsSchema = z.object({
  requests: z.number().int(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  cacheReadTokens: z.number().int(),
  cacheWriteTokens: z.number().int(),
  /** Sum of the four token fields. */
  totalTokens: z.number().int(),
  /** API list-price equivalent. An estimate: a subscription is not billed per token. */
  estCostUsd: z.number(),
})
export type UsageTotals = z.infer<typeof usageTotalsSchema>

export const usageSummarySchema = z.object({
  period: usagePeriodSchema,
  /** Null when the summary covers every pea. */
  peaId: z.string().nullable(),
  totals: usageTotalsSchema,
  /** Includes deleted peas (name kept for the record). Sorted by totalTokens desc. */
  byPea: z.array(
    z.object({
      peaId: z.string(),
      name: z.string(),
      hue: z.number(),
      totals: usageTotalsSchema,
    }),
  ),
  byModel: z.array(z.object({ model: z.string(), totals: usageTotalsSchema })),
  byKind: z.array(
    z.object({ kind: z.enum(USAGE_KINDS), totals: usageTotalsSchema }),
  ),
  /** One entry per local day in the period, oldest first, gaps filled with zeros. */
  daily: z.array(z.object({ date: z.string(), totals: usageTotalsSchema })),
})
export type UsageSummary = z.infer<typeof usageSummarySchema>
