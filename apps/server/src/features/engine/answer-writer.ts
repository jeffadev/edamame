import { trimMiddle } from "../../lib/text"
import type { TextWriter } from "./bubble-writer"
import { SILENT_MARKER } from "./envelope"

/** As much as the thread keeps of a tool's output, so both sides see it all. */
const ANSWER_MAX = 6000

/** Keeps what a pea writes for the pea that asked, out of the thread. */
export class AnswerWriter implements TextWriter {
  private readonly blocks: string[] = []
  silent = false

  get count() {
    return this.blocks.length
  }

  get text() {
    return trimMiddle(this.blocks.join("\n\n"), ANSWER_MAX)
  }

  write(written: string) {
    const text = written.trim()
    if (text === SILENT_MARKER) {
      this.silent = true
    } else if (text) {
      this.blocks.push(text)
    }
    return Promise.resolve()
  }
}
