import type { AddCardInput, SavedCard } from "@edamame/shared/cards"
import { useQueryClient } from "@tanstack/react-query"
import { useId, useState } from "react"

import { Sheet, SheetButton } from "@/components/sheet"
import { errorText } from "@/lib/api/api-error"
import { api } from "@/lib/api/client"
import { savedCardsQuery } from "@/lib/saved-cards-query"

import { CardForm } from "./card-form"

interface AddCardSheetProps {
  isOpen: boolean
  onClose: () => void
  onAdded?: (card: SavedCard) => void
}

export function AddCardSheet({ isOpen, onClose, onAdded }: AddCardSheetProps) {
  const id = useId()
  const queryClient = useQueryClient()
  const [input, setInput] = useState<AddCardInput | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!input || isSaving) {
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      const card = await api().addCard(input)
      queryClient.setQueryData(savedCardsQuery().queryKey, (cards) => [
        card,
        ...(cards ?? []),
      ])
      setInput(null)
      onAdded?.(card)
      onClose()
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title="Add a card"
      leading={<SheetButton onClick={onClose}>Cancel</SheetButton>}
      trailing={
        <SheetButton
          type="submit"
          form={id}
          isStrong
          disabled={!input || isSaving}
        >
          Save
        </SheetButton>
      }
    >
      <CardForm
        id={id}
        readOnly={isSaving}
        onChange={setInput}
        onSubmit={() => void save()}
        footer="Kept encrypted on your own server. Peas only learn what you call it, never the number."
      />
      {error !== null && (
        <p role="alert" className="px-4 pt-3 text-[15px] text-destructive">
          {error}
        </p>
      )}
    </Sheet>
  )
}
