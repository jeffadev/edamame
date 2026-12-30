import { z } from "zod"

/** Searches and opens pages on OpenAI's servers, so never on this network. */
const WEB_SEARCH = "web_search"

interface Offer {
  type: string
  name?: string | undefined
  tools?: Offer[] | undefined
}

const offerSchema: z.ZodType<Offer> = z.lazy(() =>
  z.object({
    type: z.string(),
    name: z.string().optional(),
    tools: z.array(offerSchema).optional(),
  }),
)
const requestSchema = z.object({
  tools: z.array(offerSchema).nullish(),
  input: z
    .array(
      z.object({ type: z.string().optional(), tools: z.unknown().optional() }),
    )
    .nullish(),
})

/** What one turn may offer the model. */
export interface AllowedTools {
  names: string[]
  webSearch: boolean
}

/**
 * The tools a request to the model offers that it should not: a shell, a file
 * tool, anything that is not the pea's own. Throws when it cannot tell.
 */
export function extraTools(body: string, allowed: AllowedTools) {
  const { tools, input } = requestSchema.parse(JSON.parse(body))
  // Codex can also hand out tools in the middle of the conversation.
  const inInput = (input ?? []).flatMap((item) =>
    item.tools === undefined ? [] : z.array(offerSchema).parse(item.tools),
  )
  return [...(tools ?? []), ...inInput].flatMap((offer) => {
    const isAllowed =
      offer.type === WEB_SEARCH
        ? allowed.webSearch
        : offer.type === "function" &&
          offer.name !== undefined &&
          allowed.names.includes(offer.name)
    return isAllowed ? [] : [offer.name ?? offer.type]
  })
}
