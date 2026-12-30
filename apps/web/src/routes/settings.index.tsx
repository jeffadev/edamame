import { createFileRoute } from "@tanstack/react-router"

import { SettingsScreen } from "@/features/settings/settings-screen"
import { queryClient } from "@/lib/query-client"
import { savedLoginsQuery } from "@/lib/saved-logins-query"

export const Route = createFileRoute("/settings/")({
  loader: () => {
    // Not awaited: the count turns up when it does.
    queryClient.query(savedLoginsQuery()).catch(() => undefined)
  },
  component: SettingsScreen,
})
