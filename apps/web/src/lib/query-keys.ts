import type { UsagePeriod } from "@edamame/shared/usage"

/** Shared because event hints (`usage.changed`, …) invalidate across features. */
export const QUERY_KEYS = {
  usage: ["usage"] as const,
  usageFor: (period: UsagePeriod, peaId?: string) =>
    ["usage", period, peaId ?? "everyone"] as const,
  memory: (peaId: string) => ["memory", peaId] as const,
  logins: ["logins"] as const,
  cards: ["cards"] as const,
  details: ["details"] as const,
  problems: ["problems"] as const,
  search: (query: string) => ["search", query] as const,
}
