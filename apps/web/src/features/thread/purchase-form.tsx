import { isSharedCheckout, type Purchase } from "@edamame/shared/approvals"
import { isCardExpired } from "@edamame/shared/cards"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { AddCardSheet } from "@/components/add-card-sheet"
import { RowSelect } from "@/components/field-rows"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { savedCardsQuery } from "@/lib/saved-cards-query"

import { ApprovalButtons } from "./approval-buttons"
import type { ApprovalAnswer } from "./use-approval"

interface PurchaseFormProps {
  purchase: Purchase
  answer: ApprovalAnswer
  isAnswered: boolean
}

export function PurchaseForm({
  purchase,
  answer,
  isAnswered,
}: PurchaseFormProps) {
  const cards = useQuery(savedCardsQuery())
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [always, setAlways] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const usable = cards.data?.filter((card) => !isCardExpired(card)) ?? []
  const card = usable.find(({ id }) => id === pickedId) ?? usable[0]

  return (
    <>
      {card && (
        <label className="mx-1 flex h-11 items-center gap-3 rounded-xl border border-input bg-background/40 px-3 text-[15px] transition-colors focus-within:border-ring hover:border-ring/60">
          <span className="shrink-0 text-muted-foreground">Pay with</span>
          <RowSelect
            value={card.id}
            disabled={answer.isBusy}
            onChange={(event) => {
              setPickedId(event.target.value)
            }}
            className="h-11 text-[15px]"
          >
            {usable.map(({ id, label, last4 }) => (
              <option key={id} value={id}>
                {label} ({last4})
              </option>
            ))}
          </RowSelect>
        </label>
      )}
      {cards.isSuccess && !card && (
        <Button
          variant="secondary"
          onClick={() => {
            setIsAdding(true)
          }}
          className="h-11 w-full text-[17px]"
        >
          Add a card
        </Button>
      )}
      {cards.isError && !cards.data && (
        <Button
          variant="secondary"
          onClick={() => void cards.refetch()}
          className="h-11 w-full text-[17px]"
        >
          Couldn’t load your cards. Try again
        </Button>
      )}
      {isSharedCheckout(purchase.site) ? (
        <p className="px-2 py-2.5 text-[13px] text-pretty text-muted-foreground">
          Many shops use this payment page, so peas ask here every time.
        </p>
      ) : (
        <label className="group flex min-h-11 items-center gap-2.5 px-2 text-[15px]">
          <Checkbox
            checked={always}
            disabled={answer.isBusy}
            onCheckedChange={setAlways}
            className="size-5 group-hover:border-ring"
          />
          Always allow on this site
        </label>
      )}
      <ApprovalButtons
        answer={answer}
        isAnswered={isAnswered}
        canAllow={card !== undefined}
        onAllow={() => {
          if (card) {
            answer.send({ allow: true, cardId: card.id, always })
          }
        }}
      />
      <AddCardSheet
        isOpen={isAdding}
        onClose={() => {
          setIsAdding(false)
        }}
        onAdded={({ id }) => {
          setPickedId(id)
        }}
      />
    </>
  )
}
