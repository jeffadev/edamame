import type { UpdateStatus } from "@edamame/shared/updates"

import { DAY } from "./seed-peas"

const RUNNING = "0.1.0"
const NEWER = "0.2.0"

/**
 * `?update` in the address: a newer release is out. `?update=manual` is one
 * this server cannot install itself, `?update=failed` one that did not go in.
 */
export function seedUpdate(asked: string | null, now: number): UpdateStatus {
  if (asked === null) {
    return { current: RUNNING, latest: null, canInstall: true, state: "idle" }
  }
  return {
    current: RUNNING,
    latest: {
      version: NEWER,
      url: `https://example.com/edamame/releases/v${NEWER}`,
      publishedAt: now - 2 * DAY,
    },
    canInstall: asked !== "manual",
    state: asked === "failed" ? "failed" : "idle",
  }
}
