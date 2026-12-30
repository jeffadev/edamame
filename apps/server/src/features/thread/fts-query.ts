const WORD_PATTERN = /[\p{L}\p{N}]+/gu
const MAX_WORDS = 12

/**
 * Turns whatever was typed into a safe FTS5 query. "all" needs every word
 * (search box); "any" ranks by how many match (a pea's fuzzy recall).
 */
export function buildFtsQuery(text: string, mode: "all" | "any") {
  const words = (text.match(WORD_PATTERN) ?? []).slice(0, MAX_WORDS)
  return words.length === 0
    ? null
    : words.map((word) => `"${word}"*`).join(mode === "all" ? " " : " OR ")
}
