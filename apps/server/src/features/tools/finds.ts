import type { Attachment, Find } from "@edamame/shared/thread"
import { z } from "zod"

import { errorMessage } from "../../lib/text"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { assertUserIsThere } from "./peers"

const MAX_FINDS = 12
const TITLE_MAX = 80
const PRICE_MAX = 40
const NOTE_MAX = 140

const webAddress = z.url({ protocol: /^https?$/ }).max(2000)

const findInput = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  url: webAddress.describe("The page of this one thing, not of a list"),
  price: z.string().trim().min(1).max(PRICE_MAX).optional(),
  note: z
    .string()
    .trim()
    .min(1)
    .max(NOTE_MAX)
    .optional()
    .describe("A few words: why this one, sizes left, the catch"),
  picture: webAddress
    .optional()
    .describe("Address of a picture. Only when the page's own is no good."),
})

export function createFindsTools(
  ctx: ToolContext,
  { attachments, computer, thread, report }: ToolDeps,
) {
  const { pea, turnId, signal } = ctx

  /** No picture is no reason to keep the finds back. */
  async function picturesOf(finds: z.infer<typeof findInput>[]) {
    try {
      return await computer.pagePictures(
        finds.map(({ url, picture }) => ({ url, picture })),
      )
    } catch (error) {
      console.warn("No pictures for the finds:", errorMessage(error))
      report({
        kind: "internal_error",
        where: "tools.finds",
        level: "warning",
        error,
        context: { tool: "show_finds" },
        peaId: pea.id,
        turnId,
      })
      return []
    }
  }

  return [
    defineTool(
      "show_finds",
      "Show the user things you found as numbered cards they can swipe through and open: products, places, listings. Gets the picture from each page by itself, which takes a few seconds. Send them all in one call, the best first.",
      { finds: z.array(findInput).min(1).max(MAX_FINDS) },
      async ({ finds }) => {
        assertUserIsThere(ctx)
        const pictures = await picturesOf(finds)
        signal.throwIfAborted()
        const files: Attachment[] = []
        const cards: Find[] = []
        for (const [index, { title, url, price, note }] of finds.entries()) {
          const data = pictures[index]
          const file = data && (await attachments.save(data, title, ""))
          if (file) {
            files.push(file)
          }
          cards.push({
            title,
            url,
            price: price ?? null,
            note: note ?? null,
            imageUrl: file?.url ?? null,
          })
        }
        await thread.addFinds(pea.id, turnId, cards, files)
        const missing = cards.flatMap(({ imageUrl }, index) =>
          imageUrl === null ? [String(index + 1)] : [],
        )
        return [
          `They see ${String(cards.length)} cards now, numbered in your order.`,
          missing.length > 0 &&
            `No picture could be had for ${missing.join(", ")}; that is fine, do not send them again.`,
          "Finish with one short text: your pick and why. Do not repeat what is on the cards.",
        ]
          .filter(Boolean)
          .join(" ")
      },
    ),
  ]
}
