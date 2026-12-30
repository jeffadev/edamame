import { countryName, type SavedDetails } from "@edamame/shared/details"
import { useQuery } from "@tanstack/react-query"
import { MapPin } from "lucide-react"
import { useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { savedDetailsQuery } from "@/lib/saved-details-query"

import { DetailsSheet } from "./details-sheet"

function detailText({ street, city, country, email }: SavedDetails) {
  const place = [street, city, countryName(country)].filter(Boolean).join(", ")
  return place || email
}

export function DetailsGroup() {
  const details = useQuery(savedDetailsQuery())
  /** What the sheet shows. It stays while the sheet slides away. */
  const [shown, setShown] = useState<SavedDetails | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  /** A new form each time it opens, so nothing half typed comes back. */
  const [visit, setVisit] = useState(0)

  function open(next: SavedDetails | null) {
    setShown(next)
    setVisit(visit + 1)
    setIsOpen(true)
  }

  return (
    <>
      <Group
        title="Your details"
        footer="Peas fill these into order forms without asking. All they learn is what you call it, like Home, and the city, region and country."
      >
        {details.data?.map((each) => (
          <Row
            key={each.id}
            icon={
              <MapPin
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            }
            title={each.label}
            detail={detailText(each)}
            hasChevron
            onClick={() => {
              open(each)
            }}
          />
        ))}
        {details.isError && !details.data && (
          <Row
            title="Couldn’t load your details"
            detail="Tap to try again"
            onClick={() => void details.refetch()}
          />
        )}
        <Row
          title={
            details.data?.length ? "Add another address" : "Add your details"
          }
          tone="tint"
          onClick={() => {
            open(null)
          }}
        />
      </Group>
      <DetailsSheet
        key={visit}
        details={shown}
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false)
        }}
      />
    </>
  )
}
