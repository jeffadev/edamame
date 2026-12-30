import type { CliHealth } from "@edamame/shared/settings"

const FRESH_MS = 60_000

/**
 * Is a CLI usable? Checking starts processes, so the answer is cached and
 * refreshed in the background: a page load never waits for it twice.
 */
export function cachedHealth(check: () => Promise<CliHealth>) {
  let latest: CliHealth | null = null
  let checkedAt = 0
  let running: Promise<CliHealth> | null = null

  function refresh() {
    running ??= check().then((health) => {
      latest = health
      checkedAt = Date.now()
      running = null
      return health
    })
    return running
  }

  return async function health(): Promise<CliHealth> {
    if (latest && Date.now() - checkedAt <= FRESH_MS) {
      return latest
    }
    const pending = refresh()
    // Something was wrong last time: wait, so fixing it shows right away.
    return latest?.hint === null ? latest : await pending
  }
}
