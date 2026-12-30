import type { Pea } from "@edamame/shared/peas"
import type { UpdateStatus } from "@edamame/shared/updates"

import { isBusy } from "@/lib/pea-status"

/** Worth a button: a newer release, or one on its way in, or one that failed. */
export function isUpdateShown(update: UpdateStatus | null) {
  return update !== null && (update.latest !== null || update.state !== "idle")
}

/** Updating restarts the server, and that ends whatever a pea is doing. */
export function busyWarning(peas: Pea[]) {
  const busy = peas.filter((pea) => isBusy(pea.status))
  const [first] = busy
  if (!first) {
    return null
  }
  const who =
    busy.length === 1 ? `${first.name} is` : `${String(busy.length)} peas are`
  return `${who} in the middle of something. Updating stops it.`
}
