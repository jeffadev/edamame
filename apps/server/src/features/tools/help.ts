import { z } from "zod"

import { SILENT_MARKER } from "../engine/envelope"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { assertUserIsThere } from "./peers"

const REASON_MAX = 240

export const reasonSchema = z
  .string()
  .trim()
  .min(1)
  .max(REASON_MAX)
  .describe(
    "One short sentence to the user, in your own voice, saying what you need",
  )

export function createHelpTools(
  ctx: ToolContext,
  { thread, computer }: ToolDeps,
) {
  const { pea, turnId } = ctx
  /** One note per turn, however often the pea asks. */
  let asked = false
  return [
    defineTool(
      "ask_for_help",
      "Ask the user to do one step on the screen that only a person can or should do: a captcha, a code sent to their phone, confirming a payment, or a sign-in that ask_for_login cannot do. Bring the screen to that step first. They get your reason with a button that opens the screen.",
      {
        reason: reasonSchema,
      },
      async ({ reason }) => {
        assertUserIsThere(ctx)
        if (!asked) {
          asked = true
          await thread.addHelpRequest(pea.id, turnId, reason)
          computer.keepScreenForHelp(pea, turnId)
        }
        return `They see your reason as a message now. Stop here: no more tools, leave the screen exactly as it is, and answer exactly ${SILENT_MARKER} so you do not say it twice. You will be told when they hand the screen back; look at it then and carry on.`
      },
    ),
  ]
}
