const EMOJI_ONLY_PATTERN =
  /^(?:\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u

/** One to three emoji and nothing else are sent big, with no bubble. */
export function isBigEmoji(text: string) {
  return EMOJI_ONLY_PATTERN.test(text.trim())
}
