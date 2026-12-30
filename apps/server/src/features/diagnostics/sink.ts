import type { SharedReport } from "./shared-report"

/** Where shared reports go. It only ever sees what may leave this machine. */
export interface TelemetrySink {
  /** One try. Rejects when that did not work. */
  send: (report: SharedReport, installId: string) => Promise<void>
}
