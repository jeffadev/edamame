import type { Pea } from "@edamame/shared/peas"

const CODE_FENCE_PATTERN = /```\w*\n?|```/g
const LINK_PATTERN = /\[([^\]]+)\]\([^)]+\)/g
// Only at the edges of words, so my_file and 2*3 keep theirs.
const MARK_PATTERN = /(?<!\w)[*_`]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}(?!\w)/g
const LIST_PATTERN = /^\s*[-*]\s+/gm

/** A message as one plain line: no markdown marks in the list. */
export function plainText(text: string) {
  return text
    .replaceAll(CODE_FENCE_PATTERN, "")
    .replaceAll(LINK_PATTERN, "$1")
    .replaceAll(LIST_PATTERN, "")
    .replaceAll(MARK_PATTERN, "")
    .replaceAll(/\s+/g, " ")
    .trim()
}

export function previewText(pea: Pea) {
  if (!pea.lastMessage) {
    return pea.tagline === "" ? "Just sprouted" : pea.tagline
  }
  const text = plainText(pea.lastMessage.text)
  return text === "" ? "Attachment" : text
}
