import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"

export function savedLoginsQuery() {
  return queryOptions({
    queryKey: QUERY_KEYS.logins,
    queryFn: () => api().logins(),
  })
}
