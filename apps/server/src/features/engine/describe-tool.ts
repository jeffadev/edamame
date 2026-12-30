import { PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

import { clip, oneLine } from "../../lib/text"
import { DESCRIPTIONS } from "./tool-descriptions"

const SUBJECT_LENGTH = 80

/** "https://www.example.com/" as people say it: "example.com". */
function plainAddress(text: string) {
  return /^https?:\/\//i.test(text)
    ? text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")
    : text
}

function subjectOf(input: unknown, fields: string | string[] = []) {
  if (typeof input !== "object" || input === null) {
    return ""
  }
  for (const field of [fields].flat()) {
    const value: unknown = Object.getOwnPropertyDescriptor(input, field)?.value
    if (typeof value === "string") {
      return clip(plainAddress(oneLine(value)), SUBJECT_LENGTH)
    }
  }
  return ""
}

/** What a tool call looks like in the thread and in the presence line. */
export function describeTool(tool: string, input: unknown) {
  const found = DESCRIPTIONS[tool]
  if (!found) {
    return {
      tool,
      kind: "other" as const,
      status: "thinking" as const,
      title: `used ${tool}`,
      doing: `using ${tool}`,
      failed: null,
    }
  }
  const subject = subjectOf(input, found.subject)
  return {
    tool,
    kind: found.kind,
    status: found.status,
    title: found.title(subject),
    doing: found.doing(subject),
    failed: found.failed?.(subject) ?? null,
  }
}

/** The presence line of a pea that is answering another one. */
export function talkingWith(askedBy: string | null) {
  return askedBy === null
    ? null
    : describeTool(PEA_MESSAGE_TOOL, { from: askedBy }).doing
}
