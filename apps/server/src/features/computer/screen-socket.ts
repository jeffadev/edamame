import type { WebSocketHandler } from "bun"

import { errorMessage } from "../../lib/text"
import type { ScreenStream } from "./screen"
import type { ComputerService } from "./service"

const MAX_VIEWERS = 8
const GONE = 1011
const BUSY = 1013
/** The most a viewer sends at once is a pasted text. */
const MAX_MESSAGE_BYTES = 1024 * 1024

export interface ScreenSocketData {
  stream: ScreenStream | null
  /** Whose window they want to see. */
  peaId: string | null
  /** Set while the viewer is behind: continues the stream. */
  resume: (() => void) | null
}

/**
 * Joins a viewer's WebSocket to the desktop's VNC port. Each viewer has a
 * stream of its own, which ends with the socket.
 */
export function createScreenSocket(
  computer: Pick<ComputerService, "openScreen">,
): WebSocketHandler<ScreenSocketData> {
  let viewers = 0
  return {
    maxPayloadLength: MAX_MESSAGE_BYTES,

    open(socket) {
      const { data } = socket
      viewers += 1
      if (viewers > MAX_VIEWERS) {
        socket.close(BUSY, "Too many people are watching")
        return
      }
      try {
        data.stream = computer.openScreen(
          data.peaId,
          async (chunk) => {
            // -1: queued, but the viewer is not keeping up.
            if (socket.sendBinary(chunk) === -1) {
              await new Promise<void>((resolve) => {
                data.resume = resolve
              })
            }
          },
          () => {
            socket.close(GONE, "The screen went away")
          },
        )
      } catch (error) {
        socket.close(GONE, errorMessage(error))
      }
    },

    message({ data }, message) {
      if (typeof message !== "string") {
        data.stream?.write(message)
      }
    },

    drain({ data }) {
      data.resume?.()
      data.resume = null
    },

    close({ data }) {
      viewers -= 1
      data.stream?.close()
      data.resume?.()
    },
  }
}
