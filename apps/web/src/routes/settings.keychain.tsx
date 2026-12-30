import { createFileRoute } from "@tanstack/react-router"

import { KeychainScreen } from "@/features/keychain/keychain-screen"
import { queryClient } from "@/lib/query-client"
import { savedCardsQuery } from "@/lib/saved-cards-query"
import { savedDetailsQuery } from "@/lib/saved-details-query"
import { savedLoginsQuery } from "@/lib/saved-logins-query"

export const Route = createFileRoute("/settings/keychain")({
  loader: () => {
    // Not awaited: the lists have their own loading and error states.
    queryClient.query(savedLoginsQuery()).catch(() => undefined)
    queryClient.query(savedCardsQuery()).catch(() => undefined)
    queryClient.query(savedDetailsQuery()).catch(() => undefined)
  },
  component: KeychainScreen,
})
