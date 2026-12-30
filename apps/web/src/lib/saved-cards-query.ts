import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"

export function savedCardsQuery() {
  return queryOptions({
    queryKey: QUERY_KEYS.cards,
    queryFn: () => api().cards(),
  })
}
