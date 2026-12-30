import { useMemo } from "react"

import { groupBrains } from "@/lib/group-brains"
import { useLive } from "@/lib/live/store"

/** Every model a pea can run on, grouped by CLI. */
export function useBrains() {
  const models = useLive((state) => state.models)
  const clis = useLive((state) => state.clis)
  return useMemo(() => groupBrains(models, clis), [models, clis])
}
