import { QueryClient } from "@tanstack/react-query"

import { isUnauthorized } from "@/lib/api/api-error"

const STALE_MS = 15_000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_MS,
      retry: (count, error) => !isUnauthorized(error) && count < 2,
    },
  },
})
