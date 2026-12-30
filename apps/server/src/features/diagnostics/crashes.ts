import type { DiagnosticsService } from "./service"

/** What a crash waits for its report to be written, and sent if it may be. */
const LAST_WORDS_MS = 2000

/**
 * Writes down what brings the process down, then lets it go down as it would
 * have: Bun ends with code 1 on both, and the service manager starts it again.
 */
export function watchForCrashes(
  diagnostics: Pick<DiagnosticsService, "report" | "flush">,
) {
  let isEnding = false

  function crash(where: "process.exception" | "process.rejection") {
    return (error: unknown) => {
      console.error(error)
      diagnostics.report({ kind: "server_crashed", where, error })
      if (isEnding) {
        return
      }
      isEnding = true
      void Promise.race([diagnostics.flush(), Bun.sleep(LAST_WORDS_MS)])
        .catch(() => undefined)
        .then(() => process.exit(1))
    }
  }
  process.on("uncaughtException", crash("process.exception"))
  process.on("unhandledRejection", crash("process.rejection"))
}
