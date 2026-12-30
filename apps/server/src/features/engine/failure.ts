import { clip, oneLine } from "../../lib/text"

export interface Failure {
  /** Plain words for the thread. */
  reason: string
  /** Whether a fresh context might fix it. False when the CLI itself is out. */
  worthRetrying: boolean
  /** The CLI's own name for it, and what it said. For the record only. */
  code?: string | undefined
  httpStatus?: number | undefined
  detail?: string
  /** Bound to happen now and then, such as after an update. */
  isExpected?: boolean
}

const DETAIL_LENGTH = 200

/** A failure nobody has better words for. */
export function unknownFailure(cliLabel: string, detail: string): Failure {
  const text = clip(oneLine(detail), DETAIL_LENGTH)
  return {
    reason: text
      ? `Something went wrong: ${text}`
      : `Something went wrong talking to ${cliLabel}.`,
    worthRetrying: true,
  }
}
