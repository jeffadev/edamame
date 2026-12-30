import { AMOUNT_MAX, APPROVAL_TEXT_MAX } from "@edamame/shared/approvals"
import { z } from "zod"

import { BadRequestError } from "../../lib/errors"
import { PURCHASE_MINUTES } from "../cards/service"
import { SILENT_MARKER } from "../engine/envelope"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { assertUserIsThere } from "./peers"
import { createScreenAct } from "./screen-act"

const STOP_HERE = `They see it as a message now, with buttons. Stop here: no more tools, leave the screen exactly as it is, and answer exactly ${SILENT_MARKER} so you do not say it twice. You will be told what they decide.`
const HAS_DIGIT_PATTERN = /\d/

const what = z.string().trim().min(1).max(APPROVAL_TEXT_MAX)

/** Asking for a yes, and paying with a card without ever seeing it. */
export function createApprovalTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, signal } = ctx
  const { cards, computer, thread } = deps
  const act = createScreenAct(ctx, deps)
  /** One card per turn, however often the pea asks. */
  let asked = false

  return [
    defineTool(
      "ask_first",
      "Ask the user for a yes with an Allow and a Deny button. For what cannot be taken back and they have not already told you to do: sending or posting something as them, deleting what is theirs, changing an account or its security, paying without a card from here. Not for small steps or things you can undo.",
      {
        what: what.describe(
          "What you will do if they say yes, in one or two short sentences to them, with the names, places and amounts",
        ),
      },
      async ({ what: text }) => {
        if (asked) {
          return STOP_HERE
        }
        assertUserIsThere(ctx)
        signal.throwIfAborted()
        asked = true
        await thread.addApprovalRequest(pea.id, turnId, text, {
          kind: "action",
          status: "waiting",
          answeredAt: null,
        })
        return STOP_HERE
      },
    ),
    defineTool(
      "ask_to_pay",
      "Pay with one of the user's saved cards on the page in the browser. Bring it to the step with the card boxes and the final total, then call this. Either they are asked first, or you are told to go ahead because they allow it on this site. Then enter the card with card_type.",
      {
        what: what.describe(
          "What you are buying, in one short sentence to the user, in your own voice",
        ),
        amount: z
          .string()
          .trim()
          .min(1)
          .max(AMOUNT_MAX)
          .regex(HAS_DIGIT_PATTERN, "Must have a number in it")
          .describe("The final total, exactly as the page writes it"),
      },
      async ({ what: text, amount }) => {
        if (asked) {
          return STOP_HERE
        }
        signal.throwIfAborted()
        const { site } = await computer.focusedPage(pea, turnId)
        if (!(await computer.pageSays(pea, turnId, site, amount))) {
          throw new BadRequestError(
            `The page does not say ${amount} anywhere. Bring up the step that shows the final total, and give it exactly as it is written there.`,
          )
        }
        signal.throwIfAborted()
        const standing = await cards.allowStanding(pea.id, site)
        if (standing) {
          await thread.addNote(
            pea.id,
            "info",
            `Paying ${amount} on ${site} with ${standing.label}`,
            turnId,
          )
          return `Go ahead: they allow paying on ${site} without asking. Click into each box and enter the card with card_type. It works for ${String(PURCHASE_MINUTES)} minutes, on this site only.`
        }
        assertUserIsThere(ctx)
        asked = true
        await thread.addApprovalRequest(pea.id, turnId, text, {
          kind: "purchase",
          status: "waiting",
          answeredAt: null,
          site,
          amount,
          card: null,
          always: false,
        })
        computer.keepScreenForHelp(pea, turnId)
        return STOP_HERE
      },
    ),
    defineTool(
      "card_type",
      "Enter one part of the card you were allowed to pay with into the box that has the keyboard; click into the box first. Also sets a month or year list. You never see the value: the box shows dots. Returns a screenshot.",
      {
        part: z
          .enum([
            "number",
            "name",
            "expiry",
            "month",
            "year",
            "code",
            "postcode",
          ])
          .describe(
            "expiry is month and year in one box, code the security code on the card, name the holder, postcode the billing one",
          ),
      },
      async ({ part }, id) => {
        signal.throwIfAborted()
        const { site } = await computer.focusedPage(pea, turnId)
        const entry = await cards.entryFor(pea.id, site, part)
        signal.throwIfAborted()
        await computer.typeCard(pea, turnId, entry)
        return await act(
          { do: "look" },
          id,
          `Entered the ${part}. The screen now:`,
        )
      },
    ),
  ]
}
