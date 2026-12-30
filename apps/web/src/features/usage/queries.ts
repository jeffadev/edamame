import type { UsagePeriod } from "@edamame/shared/usage"
import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"

export const DEFAULT_PERIOD: UsagePeriod = "7d"

export function usageQuery(period: UsagePeriod) {
  return queryOptions({
    queryKey: QUERY_KEYS.usageFor(period),
    queryFn: () => api().usage(period),
  })
}
