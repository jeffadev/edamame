import type {
  SendMessageInput,
  SendMessageResult,
} from "@edamame/shared/thread"

import { BadRequestError } from "../../lib/errors"
import type { AttachmentsService } from "../attachments/service"
import { computerUploadPath } from "../computer/files"
import type { ComputerService } from "../computer/service"
import type { Engine } from "../engine/engine"
import type { Roster } from "../peas/roster"
import type { ThreadService } from "./service"

export interface MessagesDeps {
  roster: Roster
  thread: ThreadService
  engine: Engine
  attachments: AttachmentsService
  computer: ComputerService
}

/** Saves what the user sent and makes sure a turn will answer it. */
export function createSendMessage(deps: MessagesDeps) {
  const { roster, thread, engine, attachments, computer } = deps
  return async function sendMessage(
    peaId: string,
    input: SendMessageInput,
  ): Promise<SendMessageResult> {
    await roster.require(peaId)
    const files = await attachments.getMany(input.attachmentIds ?? [])
    if (input.text.trim() === "" && files.length === 0) {
      throw new BadRequestError("There is nothing to send")
    }
    for (const file of files) {
      computer.queueUpload(
        computerUploadPath(file),
        attachments.filePath(file.id),
      )
    }
    const turnId = engine.nextChatTurn(peaId)
    const item = await thread.addUserMessage(peaId, turnId, input.text, files)
    engine.enqueueChat(peaId, turnId)
    return { item, turnId }
  }
}

export type SendMessage = ReturnType<typeof createSendMessage>
