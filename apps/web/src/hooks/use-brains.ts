import { useMemo } from "react"

import { groupBrains, pickableModels } from "@/lib/group-brains"
import { useLive } from "@/lib/live/store"

/** The models to choose from, grouped by CLI. `current` is always there. */
export function useBrains(current: string | undefined) {
  const models = useLive((state) => state.models)
  const clis = useLive((state) => state.clis)
  return useMemo(
    () => groupBrains(pickableModels(models, clis, current), clis),
    [models, clis, current],
  )
}
