import {
  DETAILS_FALLBACK_LABEL,
  type SavedDetails,
} from "@edamame/shared/details"

import type { EdamameApi } from "@/lib/api/types"

import { nextId } from "./thread-builder"
import { type MockWorld, notFound } from "./world"

type Handlers = Pick<
  EdamameApi,
  "details" | "addDetails" | "updateDetails" | "deleteDetails"
>

export function detailsHandlers(
  world: MockWorld,
  respond: <T>(work: () => T) => Promise<T>,
): Handlers {
  function requireDetails(detailsId: string) {
    const found = world.details.find(({ id }) => id === detailsId)
    if (!found) {
      throw notFound("address")
    }
    return found
  }

  return {
    details: () => respond(() => world.details),
    addDetails: (input) =>
      respond(() => {
        const now = Date.now()
        const added: SavedDetails = {
          ...input,
          id: nextId("details"),
          label: input.label || DETAILS_FALLBACK_LABEL,
          createdAt: now,
          updatedAt: now,
        }
        world.details = [...world.details, added]
        return added
      }),
    updateDetails: (detailsId, input) =>
      respond(() => {
        const updated: SavedDetails = {
          ...requireDetails(detailsId),
          ...input,
          label: input.label || DETAILS_FALLBACK_LABEL,
          updatedAt: Date.now(),
        }
        world.details = world.details.map((each) =>
          each.id === detailsId ? updated : each,
        )
        return updated
      }),
    deleteDetails: (detailsId) =>
      respond(() => {
        requireDetails(detailsId)
        world.details = world.details.filter(({ id }) => id !== detailsId)
      }),
  }
}
