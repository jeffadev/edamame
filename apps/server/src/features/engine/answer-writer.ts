import { trimMiddle } from "../../lib/text"
import { NEXT_MARKER } from "./bubble-splitter"
import type { TextWriter } from "./bubble-writer"
import { SILENT_MARKER } from "./envelope"

/** As much as the thread keeps of a tool's output, so both sides see it all. */
const ANSWER_MAX = 6000

/** Keeps what a pea writes for the pea that asked, out of the thread. */
export class AnswerWriter implements TextWriter {
  private current = ""
  private readonly blocks: string[] = []
  silent = false

  get count() {
    return this.blocks.length
  }

  get text() {
    return trimMiddle(this.blocks.join("\n\n"), ANSWER_MAX)
  }

  push(delta: string) {
    this.current += delta
    return Promise.resolve()
  }

  end() {
    const text = this.current
      .split("\n")
      .filter((line) => line.trim() !== NEXT_MARKER)
      .join("\n")
      .trim()
    this.current = ""
    if (text === SILENT_MARKER) {
      this.silent = true
    } else if (text) {
      this.blocks.push(text)
    }
    return Promise.resolve()
  }

  stop() {
    return this.end()
  }
}
