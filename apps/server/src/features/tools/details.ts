import type { SavedDetails } from "@edamame/shared/details"
import { z } from "zod"

import { AppError } from "../../lib/errors"
import { describeDetails } from "../details/service"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { createScreenAct } from "./screen-act"

const NONE_SAVED =
  "The user has no details saved. Tell them once that they can save their name, address, email and phone in Settings, Keychain, Your details, and that you fill them in from then on without asking. If they would rather not, ask for all this form needs in one text."

const PARTS = [
  "first name",
  "last name",
  "full name",
  "email",
  "phone",
  "street",
  "second line",
  "postcode",
  "city",
] as const

function partOf(details: SavedDetails, part: (typeof PARTS)[number]) {
  switch (part) {
    case "first name":
      return details.firstName
    case "last name":
      return details.lastName
    case "full name":
      return `${details.firstName} ${details.lastName}`.trim()
    case "second line":
      return details.street2
    default:
      return details[part]
  }
}

const which = z
  .string()
  .optional()
  .describe("Their name, like Home. Leave out for the usual ones.")

/** Filling in who and where the user is, without the pea seeing it. */
export function createDetailsTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, signal } = ctx
  const { computer, details, thread } = deps
  const act = createScreenAct(ctx, deps)
  /** One line per site and turn, for the user to see. */
  const told = new Set<string>()

  async function ready(site: string, saved: SavedDetails) {
    signal.throwIfAborted()
    // First, so that not even a failure half way leaves them in a picture.
    await details.markUsed(saved.id, site)
    if (!told.has(site)) {
      told.add(site)
      const text = `Filling in your ${saved.label} details on ${site}`
      await thread.addNote(pea.id, "info", text, turnId)
    }
  }

  return [
    defineTool(
      "details_list",
      "Which contact and delivery details the user has saved: what they call them and the city and country, never more. For finding out whether a shop delivers there. To fill them in you do not need this.",
      {},
      async () => {
        const all = await details.list()
        return all.length === 0
          ? NONE_SAVED
          : all.map(describeDetails).join("\n")
      },
    ),
    defineTool(
      "fill_details",
      "Fill the form on the screen with the user's saved name, email, phone and address, all boxes at once. Click into one of its boxes first. No need to ask them. You never see the values: the boxes show dots, except for city, region and country. Tells you which boxes are left. Returns a screenshot.",
      { which },
      async ({ which: label }, id) => {
        const saved = await details.choose(label)
        if (!saved) {
          return NONE_SAVED
        }
        const { site } = await computer.focusedPage(pea, turnId)
        await ready(site, saved)
        const { filled, left } = await computer.fillDetails(pea, turnId, {
          site,
          details: saved,
        })
        const note = [
          filled.length > 0
            ? `Filled in from ${describeDetails(saved)}: ${filled.join(", ")}.`
            : "Found no box here for any of the details. Click into each box and use details_type.",
          left.length > 0 && `Still empty and needed: ${left.join(", ")}.`,
          "The dots and grey bars are on purpose. The screen now:",
        ]
        return await act({ do: "look" }, id, note.filter(Boolean).join(" "))
      },
    ),
    defineTool(
      "details_type",
      "Type one part of the user's saved details into the box that has the keyboard, for a box that fill_details left out. Click into it first; if there is something in it, press ctrl+a. Pick the country and region yourself. Returns a screenshot.",
      { part: z.enum(PARTS), which },
      async ({ part, which: label }, id) => {
        const saved = await details.choose(label)
        if (!saved) {
          return NONE_SAVED
        }
        const text = partOf(saved, part)
        if (!text) {
          throw new AppError(
            422,
            "DETAILS_PART",
            `There is no ${part} in ${saved.label}. Leave the box empty, or ask the user if the form insists.`,
          )
        }
        const { site } = await computer.focusedPage(pea, turnId)
        await ready(site, saved)
        await computer.typeLogin(pea, turnId, { site, kind: "text", text })
        return await act(
          { do: "look" },
          id,
          `Typed the ${part}. The screen now:`,
        )
      },
    ),
  ]
}
