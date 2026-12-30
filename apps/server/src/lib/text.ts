const WHITESPACE_RUN = /\s+/g

export function oneLine(text: string) {
  return text.replace(WHITESPACE_RUN, " ").trim()
}

/** Shortens to at most `max` characters, ending in an ellipsis when cut. */
export function clip(text: string, max: number) {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

/** Keeps the start and the end of long output, where the useful parts are. */
export function trimMiddle(text: string, max: number) {
  if (text.length <= max) {
    return text
  }
  const head = Math.ceil(max * 0.6)
  const tail = max - head
  const dropped = text.length - head - tail
  return `${text.slice(0, head)}\n[… ${String(dropped)} characters left out …]\n${text.slice(-tail)}`
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
