import { isCardExpired, type SavedCard } from "@edamame/shared/cards"
import { useQuery } from "@tanstack/react-query"
import { CreditCard } from "lucide-react"
import { useState } from "react"

import { AddCardSheet } from "@/components/add-card-sheet"
import { expiryText } from "@/components/card-text"
import { Group, Row } from "@/components/grouped-list"
import { savedCardsQuery } from "@/lib/saved-cards-query"

import { CardSheet } from "./card-sheet"

function detailText(card: SavedCard) {
  const name = card.label === card.brand ? "" : `${card.brand} `
  const date = expiryText(card)
  const expiry = isCardExpired(card) ? `expired ${date}` : `expires ${date}`
  return `${name}•••• ${card.last4}, ${expiry}`
}

export function CardsGroup() {
  const cards = useQuery(savedCardsQuery())
  const [isAdding, setIsAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  // The card outlives `openId`, so its name stays while the sheet slides away.
  const [shown, setShown] = useState<SavedCard | null>(null)
  const current = cards.data?.find(({ id }) => id === shown?.id) ?? shown

  return (
    <>
      <Group
        title="Payment cards"
        footer="Peas ask before they pay somewhere new, and never see the number."
      >
        {cards.data?.map((card) => (
          <Row
            key={card.id}
            icon={
              <CreditCard
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            }
            title={card.label}
            detail={detailText(card)}
            hasChevron
            onClick={() => {
              setShown(card)
              setOpenId(card.id)
            }}
          />
        ))}
        {cards.isError && !cards.data && (
          <Row
            title="Couldn’t load your cards"
            detail="Tap to try again"
            onClick={() => void cards.refetch()}
          />
        )}
        <Row
          title="Add a card"
          tone="tint"
          onClick={() => {
            setIsAdding(true)
          }}
        />
      </Group>
      <AddCardSheet
        isOpen={isAdding}
        onClose={() => {
          setIsAdding(false)
        }}
      />
      {current && (
        <CardSheet
          key={current.id}
          card={current}
          isOpen={openId === current.id}
          onClose={() => {
            setOpenId(null)
          }}
        />
      )}
    </>
  )
}
