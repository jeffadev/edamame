import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"

export function problemsQuery() {
  return queryOptions({
    queryKey: QUERY_KEYS.problems,
    queryFn: () => api().problems(),
    // Nothing announces a new one, so look again on every visit.
    staleTime: 0,
  })
}
