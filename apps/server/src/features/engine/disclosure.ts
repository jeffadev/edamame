import { PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

import { errorMessage } from "../../lib/text"
import type { ThreadService } from "../thread/service"
import { describeTool } from "./describe-tool"
import type { Asked } from "./envelope"
import type { TurnOutcome } from "./turn"

/**
 * Shows the user, in the thread of the pea that was asked, who asked and
 * what. Its answer goes there too, and nowhere else in that thread.
 */
export async function disclose(
  thread: ThreadService,
  { peaId, turnId }: { peaId: string; turnId: string },
  { by, message }: Asked,
  runTurn: () => Promise<TurnOutcome>,
) {
  const input = { from: by, message }
  const { tool, kind, title } = describeTool(PEA_MESSAGE_TOOL, input)
  const line = { tool, kind, title, input }
  const id = await thread.startActivity(peaId, turnId, line)
  try {
    const outcome = await runTurn()
    const { reply, reason } = outcome
    await thread.endActivity(id, {
      status: reply === undefined ? "error" : "ok",
      outputPreview: reply ?? reason ?? "Stopped",
    })
    return outcome
  } catch (error) {
    const outputPreview = errorMessage(error)
    await thread.endActivity(id, { status: "error", outputPreview })
    throw error
  }
}
