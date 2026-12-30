import { useMemo } from "react"

import { useLive } from "@/lib/live/store"
import { byRecent } from "@/lib/pea-status"

export function useSortedPeas() {
  const peas = useLive((state) => state.peas)
  return useMemo(() => {
    const all = Object.values(peas).sort(byRecent)
    return {
      all,
      // Pinned peas keep their places, so they're always where you left them.
      pinned: all
        .filter((pea) => pea.pinned)
        .sort((a, b) => a.createdAt - b.createdAt),
      others: all.filter((pea) => !pea.pinned),
    }
  }, [peas])
}
