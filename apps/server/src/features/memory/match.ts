import type { Memory } from "@edamame/shared/memories"

const WORD_PATTERN = /[\p{L}\p{N}]+/gu
const MIN_WORD_LENGTH = 3
/** Long enough to catch "favourite"/"favorites", short enough to be useful. */
const STEM_LENGTH = 5

function stems(text: string) {
  const words = text.toLowerCase().match(WORD_PATTERN) ?? []
  return new Set(
    words
      .filter((word) => word.length >= MIN_WORD_LENGTH)
      .map((word) => word.slice(0, STEM_LENGTH)),
  )
}

/** Comparable form of a memory, to spot the same fact saved twice. */
export function normalizeFact(text: string) {
  return (text.toLowerCase().match(WORD_PATTERN) ?? []).join(" ")
}

/** Memories sharing words with the query, best match first. */
export function matchMemories(all: Memory[], query: string, limit: number) {
  const wanted = stems(query)
  return all
    .map((memory) => {
      const have = stems(memory.text)
      return {
        memory,
        score: [...wanted].filter((stem) => have.has(stem)).length,
      }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ memory }) => memory)
}
