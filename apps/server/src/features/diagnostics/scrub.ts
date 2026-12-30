import { clip, oneLine } from "../../lib/text"

const SHARED_MESSAGE_CHARS = 200

/** In this order: an address has a host in it, and a path may have digits. */
const RULES: [pattern: RegExp, stand_in: string][] = [
  [/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url]"],
  [/\bwww\.\S+/gi, "[url]"],
  [/[^\s@"'<>(]+@[^\s@"'<>)]+/g, "[email]"],
  [/(["'`])(?:(?!\1).)*[\\/](?:(?!\1).)*\1/g, "[path]"],
  [/(?<![\w.\]])(?:~|\.{1,2}|[a-z]:)?[\\/][^\s"'`,;()]+/gi, "[path]"],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[ip]"],
  [/(?<![\w:])(?:[0-9a-f]{0,4}:){2,}[0-9a-f]{0,4}(?![\w:])/gi, "[ip]"],
  [/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi, "[host]"],
  [/\b(?=[\w-]*\d)[\w-]{16,}\b/g, "[token]"],
  [/\b[\w-]{28,}\b/g, "[token]"],
  [/\d(?:[ -]?\d){4,}/g, "[number]"],
]

/**
 * Takes out whatever could point at a person or a place. For messages that
 * are our own words: a second net, not a way to make other text shareable.
 */
export function scrub(message: string) {
  const clean = RULES.reduce(
    (text, [pattern, standIn]) => text.replace(pattern, standIn),
    oneLine(message),
  )
  return clip(clean, SHARED_MESSAGE_CHARS)
}
