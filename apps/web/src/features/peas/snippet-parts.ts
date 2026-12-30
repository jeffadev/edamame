const MARK_TAG_PATTERN = /<mark>([\s\S]*?)<\/mark>/

/**
 * Splits a search snippet on its <mark> tags. Message text can contain any
 * HTML, so it's only ever rendered as text, never as markup.
 */
export function snippetParts(snippet: string) {
  return snippet
    .split(MARK_TAG_PATTERN)
    .map((text, index) => ({ text, isHit: index % 2 === 1 }))
    .filter((part) => part.text !== "")
}
