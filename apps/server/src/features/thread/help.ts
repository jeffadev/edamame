import type { Engine } from "../engine/engine"
import type { SettingsService } from "../settings/service"
import type { ThreadService } from "./service"

export interface HelpDeps {
  thread: ThreadService
  engine: Engine
  settings: SettingsService
}

/** The user did their step on the screen: the pea looks and carries on. */
export function createFinishHelp({ thread, engine, settings }: HelpDeps) {
  return async function finishHelp(messageId: string) {
    const { peaId } = await thread.requireRequest(messageId, "needs_help")
    const { item, changed } = await thread.markHelpDone(messageId)
    if (changed) {
      const { userName } = await settings.get()
      engine.enqueueNote(
        peaId,
        `${userName} did their part on the screen and handed it back. Look at the screen and carry on.`,
      )
    }
    return item
  }
}

export type FinishHelp = ReturnType<typeof createFinishHelp>
