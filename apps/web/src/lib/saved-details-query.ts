import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"

export function savedDetailsQuery() {
  return queryOptions({
    queryKey: QUERY_KEYS.details,
    queryFn: () => api().details(),
  })
}
