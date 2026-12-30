import { useQuery } from "@tanstack/react-query"

import { Group, Row } from "@/components/grouped-list"
import { savedCardsQuery } from "@/lib/saved-cards-query"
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
  const count = logins && cards && logins.length + cards.length
  return (
    <Group footer="The logins your peas can sign in with, and the cards they can pay with.">
      <Row
        title="Keychain"
        value={countText(count)}
        to="/settings/keychain"
        hasChevron
      />
    </Group>
  )
}
