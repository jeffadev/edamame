import { createFileRoute } from "@tanstack/react-router"

import { DEFAULT_PERIOD, usageQuery } from "@/features/usage/queries"
import { UsageScreen } from "@/features/usage/usage-screen"
import { queryClient } from "@/lib/query-client"

export const Route = createFileRoute("/usage")({
  loader: () => {
    // Not awaited: the screen has its own loading and error states.
    queryClient.query(usageQuery(DEFAULT_PERIOD)).catch(() => undefined)
  },
  component: UsageScreen,
})
