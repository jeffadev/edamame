import {
  COUNTRY_CODES,
  detailsInputSchema,
  type SavedDetails,
} from "@edamame/shared/details"
import { useQueryClient } from "@tanstack/react-query"
import { useId, useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { Sheet, SheetButton } from "@/components/sheet"
import { errorText } from "@/lib/api/api-error"
import { api } from "@/lib/api/client"
import { runAction } from "@/lib/run-action"
import { savedDetailsQuery } from "@/lib/saved-details-query"

import { type DetailsDraft, DetailsForm } from "./details-form"

/** Where the phone or browser says it is from, to save a long list. */
function likelyCountry() {
  const { region } = new Intl.Locale(navigator.language)
  return region && COUNTRY_CODES.includes(region) ? region : ""
}

function emptyDraft(): DetailsDraft {
  return {
    ...{ label: "", firstName: "", lastName: "", email: "", phone: "" },
    ...{ street: "", street2: "", postcode: "", city: "", region: "" },
    country: likelyCountry(),
  }
}

interface DetailsSheetProps {
  /** Null for new ones. */
  details: SavedDetails | null
  isOpen: boolean
  onClose: () => void
}

export function DetailsSheet({ details, isOpen, onClose }: DetailsSheetProps) {
  const id = useId()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<DetailsDraft>(
    () => details ?? emptyDraft(),
  )
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = detailsInputSchema.safeParse(draft).data

  async function save() {
    if (!input || isSaving) {
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      const saved = details
        ? await api().updateDetails(details.id, input)
        : await api().addDetails(input)
      queryClient.setQueryData(savedDetailsQuery().queryKey, (all = []) =>
        details
          ? all.map((each) => (each.id === saved.id ? saved : each))
          : [...all, saved],
      )
      onClose()
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setIsSaving(false)
    }
  }

  async function remove(detailsId: string) {
    const worked = await runAction(() => api().deleteDetails(detailsId))
    void queryClient.invalidateQueries({
      queryKey: savedDetailsQuery().queryKey,
    })
    if (worked) {
      onClose()
    }
  }

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={details ? details.label : "Your details"}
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
      <DetailsForm
        id={id}
        draft={draft}
        onChange={setDraft}
        onSubmit={() => void save()}
        readOnly={isSaving}
      />
      {error !== null && (
        <p role="alert" className="px-4 pt-3 text-[15px] text-destructive">
          {error}
        </p>
      )}
      {details && (
        <Group>
          <Row
            title={isConfirming ? "Tap again to delete" : "Delete details"}
            tone="destructive"
            onClick={() => {
              if (isConfirming) {
                void remove(details.id)
              } else {
                setIsConfirming(true)
              }
            }}
          />
        </Group>
      )}
    </Sheet>
  )
}
