import {
  CARD_LABEL_MAX,
  type SavedCard,
  type UpdateCardInput,
} from "@edamame/shared/cards"
import { useQueryClient } from "@tanstack/react-query"
import { X } from "lucide-react"
import { useState } from "react"

import { expiryText } from "@/components/card-text"
import { FieldRow, RowInput } from "@/components/field-rows"
import { Group, Row } from "@/components/grouped-list"
import { Sheet } from "@/components/sheet"
import { Switch } from "@/components/ui/switch"
import { api } from "@/lib/api/client"
import { runAction } from "@/lib/run-action"
import { savedCardsQuery } from "@/lib/saved-cards-query"

interface CardSheetProps {
  card: SavedCard
  isOpen: boolean
  onClose: () => void
}

/** One card: its name, where peas may pay with it unasked, and deleting it. */
export function CardSheet({ card, isOpen, onClose }: CardSheetProps) {
  const queryClient = useQueryClient()
  const [label, setLabel] = useState(card.label)
  const [isConfirming, setIsConfirming] = useState(false)

  function change(input: UpdateCardInput) {
    return runAction(async () => {
      const updated = await api().updateCard(card.id, input)
      queryClient.setQueryData(savedCardsQuery().queryKey, (cards) =>
        cards?.map((other) => (other.id === updated.id ? updated : other)),
      )
    })
  }

  async function rename() {
    const next = label.trim()
    if (
      next === "" ||
      (next !== card.label && !(await change({ label: next })))
    ) {
      setLabel(card.label)
    }
  }

  async function remove() {
    const worked = await runAction(() => api().deleteCard(card.id))
    void queryClient.invalidateQueries({ queryKey: savedCardsQuery().queryKey })
    if (worked) {
      onClose()
    }
  }

  return (
    <Sheet open={isOpen} onClose={onClose} title={card.label}>
      <Group>
        <FieldRow label="Call it">
          <RowInput
            value={label}
            maxLength={CARD_LABEL_MAX}
            enterKeyHint="done"
            className="text-right text-tint"
            onChange={(event) => {
              setLabel(event.target.value)
            }}
            onBlur={() => void rename()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur()
              }
            }}
          />
        </FieldRow>
        <Row title={card.brand} value={`•••• ${card.last4}`} />
        <Row title="Expires" value={expiryText(card)} />
      </Group>
      <Group
        footer={
          card.asksFirst
            ? "A pea asks you the first time it wants to pay on a site."
            : "Peas can pay with this card on any site without asking you. A site that fools a pea could charge it."
        }
      >
        <FieldRow label="Ask on new sites">
          <Switch
            checked={card.asksFirst}
            onCheckedChange={(asksFirst) => void change({ asksFirst })}
            className="ml-auto"
          />
        </FieldRow>
      </Group>
      {card.sites.length > 0 && (
        <Group
          title="Always allowed on"
          footer="Peas can pay here with this card without asking."
        >
          {card.sites.map((site) => (
            <Row
              key={site}
              title={site}
              value={
                <button
                  type="button"
                  aria-label={`Ask again on ${site}`}
                  onClick={() =>
                    void change({
                      sites: card.sites.filter((other) => other !== site),
                    })
                  }
                  className="-mr-3 flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              }
            />
          ))}
        </Group>
      )}
      <Group>
        <Row
          title={isConfirming ? "Tap again to delete" : "Delete card"}
          tone="destructive"
          onClick={() => {
            if (isConfirming) {
              void remove()
            } else {
              setIsConfirming(true)
            }
          }}
        />
      </Group>
    </Sheet>
  )
}
