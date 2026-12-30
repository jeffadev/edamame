import { useQuery } from "@tanstack/react-query"

import { Group, Row } from "@/components/grouped-list"
import { savedCardsQuery } from "@/lib/saved-cards-query"
import { savedDetailsQuery } from "@/lib/saved-details-query"
import { savedLoginsQuery } from "@/lib/saved-logins-query"

/** No number until it's known: the page itself says what went wrong. */
function countText(count: number | undefined) {
  if (count === undefined) {
    return undefined
  }
  return count === 0 ? "None saved" : `${String(count)} saved`
}

export function KeychainRow() {
  const logins = useQuery(savedLoginsQuery()).data
  const cards = useQuery(savedCardsQuery()).data
  const details = useQuery(savedDetailsQuery()).data
  const count =
    logins && cards && details && logins.length + cards.length + details.length
  return (
    <Group footer="Your address, cards and logins, for your peas to fill in without seeing them.">
      <Row
        title="Keychain"
        value={countText(count)}
        to="/settings/keychain"
        hasChevron
      />
    </Group>
  )
}
