import type { EdamameApi } from "@/lib/api/types"

import type { MockWorld } from "./world"

/** Long enough to read what the sheet says meanwhile. */
const INSTALL_MS = 4000

type Handlers = Pick<EdamameApi, "update" | "checkForUpdate" | "installUpdate">

export function updateHandlers(
  world: MockWorld,
  respond: <T>(work: () => T) => Promise<T>,
): Handlers {
  return {
    update: () => respond(() => world.update),
    checkForUpdate: () => respond(() => world.update),
    installUpdate: () =>
      respond(() => {
        const { latest } = world.update
        // The real one restarts here. The demo only says it is done.
        setTimeout(() => {
          world.setUpdate({
            current: latest?.version ?? world.update.current,
            latest: null,
            state: "idle",
          })
        }, INSTALL_MS)
        return world.setUpdate({ state: "installing" })
      }),
  }
}
