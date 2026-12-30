import type { UpdatePeaInput } from "@edamame/shared/peas"

import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

/** Saves and says so if it fails. Returns whether it stuck. */
export function savePea(peaId: string, input: UpdatePeaInput) {
  return runAction(async () => {
    putPea(await api().updatePea(peaId, input))
  })
}
