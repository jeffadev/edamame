import { PEA_MESSAGE_TOOL } from "@edamame/shared/thread"
import { z } from "zod"

import { BadRequestError } from "../../lib/errors"
import type { ToolContext } from "../engine/turn"
import { pickOtherPea } from "../peas/match"
import { defineTool, type ToolDeps } from "./define-tool"

/** Long enough for a brief. More belongs in a file in /shared. */
const MESSAGE_MAX = 4000
const TEXT_MAX = 2000

/** A pea that answers another pea has nobody there to ask. */
export function assertUserIsThere({ askedBy }: Pick<ToolContext, "askedBy">) {
  if (askedBy !== null) {
    throw new BadRequestError(
      `You are answering ${askedBy}, so the user is not here to help. Say in your answer what is missing.`,
    )
  }
}

/** Peas talking to each other. */
export function createPeerTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, askedBy } = ctx
  const { engine, roster, thread } = deps
  /** One text per turn: more would be a second conversation. */
  let texted = false
  return [
    defineTool(
      PEA_MESSAGE_TOOL,
      "Ask another pea something, or tell them something. Waits for their answer and gives it to you here, which can take minutes. They have their own memory and see nothing of your thread, so write all they need. The user sees a line that you two talked and can open it, so do not repeat the exchange, unless they asked to hear it.",
      {
        pea: z.string().trim().min(1).describe("Their name, as in pea_list"),
        message: z.string().trim().min(1).max(MESSAGE_MAX),
      },
      async ({ pea: wanted, message }) => {
        const other = pickOtherPea(await roster.list(), pea.id, wanted)
        return await engine.askPea({ asker: pea, turnId }, other, message)
      },
    ),
    // Offered in every turn, although it only works in some: a list of tools
    // that changes would throw away the prompt cache of the whole session.
    defineTool(
      "text_user",
      "Text the user in your own thread while you are answering another pea. Only when that pea's message says the user should hear something from you. In any other turn, just reply.",
      { text: z.string().trim().min(1).max(TEXT_MAX) },
      async ({ text }) => {
        if (askedBy === null) {
          throw new BadRequestError(
            "The user gets your reply in this turn anyway. Just write it.",
          )
        }
        if (texted) {
          throw new BadRequestError("You have texted them already this turn.")
        }
        texted = true
        await thread.addPeaMessage(pea.id, turnId, text)
        return `Sent to the user. Now answer ${askedBy}.`
      },
    ),
  ]
}
