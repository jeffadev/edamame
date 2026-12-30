export type BubbleEvent =
  { type: "open" } | { type: "text"; text: string } | { type: "close" }

/** On a line of its own, this starts the pea's next message. */
export const NEXT_MARKER = "[[next]]"

const FENCE_PATTERN = /^\s*(`{3,}|~{3,})(.*)$/

/** Whether a line, as far as it has come, may still be just the marker. */
function mayBeMarker(line: string) {
  const text = line.trimStart()
  return (
    NEXT_MARKER.startsWith(text) ||
    (text.startsWith(NEXT_MARKER) &&
      text.slice(NEXT_MARKER.length).trim() === "")
  )
}

/**
 * Turns a stream of assistant text into bubbles. One reply is one bubble,
 * paragraphs and all: only a line that is exactly the marker starts another
 * (never inside a fenced code block). Whitespace is held back until we know
 * something follows it, so a bubble never starts or ends with blank lines,
 * and the start of a line is held back while it could still be the marker.
 */
export class BubbleSplitter {
  private open = false
  private held = ""
  private line = ""
  /** The line so far, while nothing of it has been let through. */
  private pending: string | null = ""
  private fence: string | null = null
  private events: BubbleEvent[] = []
  private text = ""

  push(delta: string): BubbleEvent[] {
    for (const char of delta) {
      if (char === "\n") {
        this.endLine()
      } else if (char !== "\r") {
        this.addToLine(char)
      }
    }
    return this.take()
  }

  /** The text block is over: closes the last bubble. */
  end(): BubbleEvent[] {
    this.releasePending()
    this.close()
    this.line = ""
    this.pending = ""
    this.fence = null
    return this.take()
  }

  private take() {
    this.flush()
    const { events } = this
    this.events = []
    return events
  }

  private flush() {
    if (this.text) {
      this.events.push({ type: "text", text: this.text })
      this.text = ""
    }
  }

  private close() {
    if (this.open) {
      this.flush()
      this.events.push({ type: "close" })
    }
    this.open = false
    this.held = ""
  }

  private addToLine(char: string) {
    this.line += char
    if (this.pending === null) {
      this.emit(char)
    } else if (this.fence === null && mayBeMarker(this.pending + char)) {
      this.pending += char
    } else {
      this.pending += char
      this.releasePending()
    }
  }

  /** The line is not the marker after all: let it through. */
  private releasePending() {
    const pending = this.pending ?? ""
    this.pending = null
    if (pending.trim() === NEXT_MARKER && this.fence === null) {
      return
    }
    for (const char of pending) {
      this.emit(char)
    }
  }

  private emit(char: string) {
    if (char === " " || char === "\t") {
      this.held += char
      return
    }
    if (!this.open) {
      this.open = true
      this.held = this.held.replaceAll("\n", "")
      this.events.push({ type: "open" })
    }
    this.text += this.held + char
    this.held = ""
  }

  private endLine() {
    const line = this.line
    const isMarker = this.fence === null && line.trim() === NEXT_MARKER
    this.line = ""
    if (isMarker) {
      this.pending = ""
      this.close()
      return
    }
    if (this.fence !== null || line.trim() !== "") {
      this.releasePending()
    }
    this.pending = ""
    this.trackFence(line)
    this.held += "\n"
  }

  private trackFence(line: string) {
    const [, marks, rest] = FENCE_PATTERN.exec(line) ?? []
    if (marks === undefined) {
      return
    }
    if (this.fence === null) {
      this.fence = marks
    } else if (marks.startsWith(this.fence) && rest?.trim() === "") {
      this.fence = null
    }
  }
}
