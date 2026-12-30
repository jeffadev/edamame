import type { ThreadService } from "../thread/service"
import { splitMessages } from "./bubble-splitter"
import { SILENT_MARKER } from "./envelope"

/** Where the text of a turn goes. */
export interface TextWriter {
  /** How many separate texts there were. */
  readonly count: number
  /** The pea chose to say nothing. */
  readonly silent: boolean
  /** Takes one whole text, as the pea wrote it. */
  write: (text: string) => Promise<void>
}

/** Posts what a pea wrote in its thread, a bubble per paragraph. */
export class BubbleWriter implements TextWriter {
  count = 0
  silent = false

  constructor(
    private readonly thread: Pick<ThreadService, "addPeaMessage">,
    private readonly peaId: string,
    private readonly turnId: string,
  ) {}

  async write(text: string) {
    for (const message of splitMessages(text)) {
      if (message === SILENT_MARKER) {
        this.silent = true
      } else {
        await this.thread.addPeaMessage(this.peaId, this.turnId, message)
        this.count += 1
      }
    }
  }
}
