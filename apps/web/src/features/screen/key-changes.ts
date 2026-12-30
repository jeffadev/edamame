const BACKSPACE = 0xff08
const RETURN = 0xff0d
const TAB = 0xff09
const LATIN_1_END = 0xff
const UNICODE_KEYSYMS = 0x01000000

function keysymOf(character: string) {
  if (character === "\n") {
    return RETURN
  }
  if (character === "\t") {
    return TAB
  }
  const code = character.codePointAt(0) ?? 0
  return code <= LATIN_1_END ? code : UNICODE_KEYSYMS + code
}

/**
 * Phone keyboards don't report keys, they edit text (and autocorrect it).
 * These are the key presses that turn one text into the other.
 */
export function keyChanges(before: string, after: string) {
  const old = Array.from(before)
  const next = Array.from(after)
  let same = 0
  while (same < old.length && same < next.length && old[same] === next[same]) {
    same += 1
  }
  return [
    ...old.slice(same).map(() => BACKSPACE),
    ...next.slice(same).map(keysymOf),
  ]
}
