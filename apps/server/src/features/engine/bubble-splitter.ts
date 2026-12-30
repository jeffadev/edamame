const FENCE_PATTERN = /^\s*(`{3,}|~{3,})(.*)$/
const LIST_ITEM_PATTERN = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\S/
/** Text that belongs to the list item above it. */
const INDENTED_PATTERN = /^(?: {2,}|\t)\s*\S/

/** Without the indent all of its lines share, which would make it code. */
function outdent(lines: string[]) {
  const indents = lines
    .filter((line) => line.trim() !== "")
    .map((line) => line.length - line.trimStart().length)
  const shared = Math.min(...indents)
  return shared > 0 ? lines.map((line) => line.slice(shared)) : lines
}

/**
 * Turns what a pea wrote into the texts it is sent as: one paragraph each,
 * so a blank line starts the next message. Two things stay whole: a fenced
 * code block, and a list with blank lines between its items.
 */
export function splitMessages(text: string): string[] {
  const messages: string[] = []
  let lines: string[] = []
  let fence: string | null = null
  let blanks = 0
  let inList = false

  function endMessage() {
    if (lines.length > 0) {
      messages.push(outdent(lines).join("\n").trimEnd())
    }
    lines = []
  }

  for (const line of text.replaceAll("\r", "").split("\n")) {
    const [, marks, rest] = FENCE_PATTERN.exec(line) ?? []
    if (fence !== null) {
      lines.push(line)
      if (marks?.startsWith(fence) && rest?.trim() === "") {
        fence = null
      }
      continue
    }
    if (line.trim() === "") {
      blanks += 1
      continue
    }
    const isListLine: boolean =
      LIST_ITEM_PATTERN.test(line) || (inList && INDENTED_PATTERN.test(line))
    if (blanks > 0 && inList && isListLine) {
      lines.push("")
    } else if (blanks > 0) {
      endMessage()
    }
    blanks = 0
    lines.push(line)
    fence = marks ?? null
    inList = isListLine && fence === null
  }
  endMessage()
  return messages
}
