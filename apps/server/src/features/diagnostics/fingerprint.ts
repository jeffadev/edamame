import { sha256 } from "../../lib/secure-compare"
import { scrub } from "./scrub"
import { parseFrames } from "./stack-frames"
import type { ProblemRow } from "./table"

const TOP_FRAMES = 5
const DIGITS_PATTERN = /\d+/g

/**
 * The same for two problems with one cause. The code, the tool and the CLI
 * count too: "a tool was cut off" means little when it lumps them together.
 */
export function fingerprintOf(
  problem: Pick<
    ProblemRow,
    "source" | "kind" | "where" | "errorName" | "message" | "stack" | "context"
  >,
) {
  const { source, kind, where, errorName, message, stack, context } = problem
  const frames = parseFrames(stack ?? "")
    .slice(0, TOP_FRAMES)
    .map((frame) => [frame.function, frame.file, frame.line])
  const place =
    frames.length > 0
      ? frames
      : scrub(message ?? "").replace(DIGITS_PATTERN, "#")
  const { cli, code, tool, runningTools, errorCode } = context
  const details = [cli, code, tool, runningTools, errorCode]
  return sha256(
    JSON.stringify([source, kind, where, errorName, place, details]),
  )
}
