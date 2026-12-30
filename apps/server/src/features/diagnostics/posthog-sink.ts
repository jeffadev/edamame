import type { SharedReport } from "./shared-report"
import type { TelemetrySink } from "./sink"

const CAPTURE_PATH = "/i/v0/e/"
const SEND_TIMEOUT_MS = 5000

export interface PostHogOptions {
  /** The project's key. It can only add events, so it may be public. */
  key: string
  host: string
}

/**
 * The report as an `$exception` event: its own fields as they are, and the
 * same facts once more in the shape PostHog groups errors by.
 */
export function toPostHogEvent(
  report: SharedReport,
  { key, installId }: { key: string; installId: string },
) {
  return {
    api_key: key,
    event: "$exception",
    distinct_id: installId,
    properties: {
      ...report,
      // No profile of anybody, and no place looked up from the address.
      $process_person_profile: false,
      $geoip_disable: true,
      $exception_list: [
        {
          type: report.errorName ?? report.kind,
          value: report.message ?? `${report.kind} in ${report.where}`,
          mechanism: { handled: true, synthetic: report.frames.length === 0 },
          stacktrace: {
            type: "raw",
            frames: report.frames.map((frame) => ({
              platform: "custom",
              lang: "javascript",
              function: frame.function ?? "?",
              filename: frame.file,
              ...(frame.line === null ? {} : { lineno: frame.line }),
              resolved: true,
              in_app: !frame.file.startsWith("node_modules/"),
            })),
          },
        },
      ],
    },
  }
}

/** Plain HTTP on purpose: an SDK would add facts of its own. */
export function createPostHogSink(
  { key, host }: PostHogOptions,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): TelemetrySink {
  const url = new URL(CAPTURE_PATH, host).href
  return {
    async send(report, installId) {
      const response = await request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(toPostHogEvent(report, { key, installId })),
        redirect: "error",
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      })
      if (!response.ok) {
        throw new Error(`PostHog answered ${String(response.status)}`)
      }
    },
  }
}
