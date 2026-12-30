import type { ThreadService } from "../thread/service"
import { type BubbleEvent, BubbleSplitter } from "./bubble-splitter"
import { SILENT_MARKER } from "./envelope"

const SAVE_EVERY_MS = 1500

/** Where the text of a turn goes. */
export interface TextWriter {
  /** How many separate texts there were. */
  readonly count: number
  /** The pea chose to say nothing. */
  readonly silent: boolean
  push: (delta: string) => Promise<void>
  /** The text block ended. */
  end: () => Promise<void>
  /** The turn was cut off: keep what is there. */
  stop: () => Promise<void>
}

/** Writes a stream of assistant text into the thread as bubbles. */
export class BubbleWriter implements TextWriter {
  private readonly splitter = new BubbleSplitter()
  private messageId: string | null = null
  /** Text held back while it could still turn out to be "[[silent]]". */
  private held = ""
  private savedAt = 0
  /** How many bubbles were posted. */
  count = 0
  /** The pea chose to say nothing. */
  silent = false

  constructor(
    private readonly thread: ThreadService,
    private readonly peaId: string,
    private readonly turnId: string,
  ) {}

  async push(delta: string) {
    await this.apply(this.splitter.push(delta))
  }

  /** The text block ended. */
  async end() {
    await this.apply(this.splitter.end())
  }

  /** The turn was cut off: keep what is there. */
  async stop() {
    this.splitter.end()
    this.held = ""
    await this.close("stopped")
  }

  private async apply(events: BubbleEvent[]) {
    for (const event of events) {
      if (event.type === "text") {
        await this.write(event.text)
      } else if (event.type === "close") {
        await this.flushHeld()
        await this.close("complete")
      }
    }
  }

  private async write(text: string) {
    if (this.messageId === null) {
      this.held += text
      if (!SILENT_MARKER.startsWith(this.held)) {
        await this.open()
      }
      return
    }
    this.append(this.messageId, text)
    if (Date.now() - this.savedAt > SAVE_EVERY_MS) {
      this.savedAt = Date.now()
      await this.thread.saveBubble(this.messageId)
    }
  }

  private async open() {
    this.messageId = await this.thread.openBubble(this.peaId, this.turnId)
    this.savedAt = Date.now()
    this.count += 1
    this.append(this.messageId, this.held)
    this.held = ""
  }

  private append(messageId: string, text: string) {
    this.thread.appendBubble(this.peaId, messageId, text)
  }

  private async flushHeld() {
    if (this.held === SILENT_MARKER) {
      this.silent = true
      this.held = ""
    } else if (this.held) {
      await this.open()
    }
  }

  private async close(status: "complete" | "stopped") {
    const { messageId } = this
    this.messageId = null
    if (messageId !== null) {
      await this.thread.closeBubble(messageId, status)
    }
  }
}
