import { z } from "zod"

import type { TurnEvent } from "../../engine/cli"
import type { TokenCounts } from "../../usage/pricing"
import type { CodexNotification } from "./app-server"
import { errorFacts, explainFailure, turnErrorSchema } from "./failure"

/** What Codex may do in a turn. Anything else would be work on the host. */
const HARMLESS_ITEMS = new Set([
  "userMessage",
  "agentMessage",
  "reasoning",
  "dynamicToolCall",
  "webSearch",
  "contextCompaction",
])

const itemSchema = z.looseObject({ type: z.string(), id: z.string() })
const itemEventSchema = z.object({ item: itemSchema })
const messageSchema = z.object({ text: z.string() })
const deltaSchema = z.object({ itemId: z.string(), delta: z.string() })
const toolCallSchema = z.object({
  tool: z.string(),
  arguments: z.unknown().optional(),
  success: z.boolean().nullish(),
  contentItems: z.array(z.object({ text: z.string().optional() })).nullish(),
})
const webSearchSchema = z.object({
  query: z.string(),
  action: z.object({ url: z.string().nullish() }).nullish(),
})
const turnEndSchema = z.object({
  turn: z.object({ status: z.string(), error: turnErrorSchema.nullish() }),
})
const usageSchema = z.object({
  turnId: z.string(),
  tokenUsage: z.object({
    last: z.object({
      inputTokens: z.number(),
      cachedInputTokens: z.number(),
      cacheWriteInputTokens: z.number().default(0),
      outputTokens: z.number(),
    }),
  }),
})

const retrySchema = z.object({
  error: turnErrorSchema,
  willRetry: z.literal(true),
})

type Item = z.infer<typeof itemSchema>

function toolEnd(item: Item, own: string | undefined): TurnEvent {
  const { success, contentItems } = toolCallSchema.parse(item)
  const reported = (contentItems ?? []).map(({ text }) => text ?? "[image]")
  return {
    type: "tool_end",
    id: item.id,
    ok: success === true,
    output: own ?? reported.join("\n"),
  }
}

/** Codex says what it searched for only once it has. */
function webSearch(item: Item): TurnEvent[] {
  const { query, action } = webSearchSchema.parse(item)
  const { id } = item
  const url = action?.url
  if (!url && !query) {
    return []
  }
  return [
    url
      ? { type: "tool_start", id, name: "WebFetch", input: { url } }
      : { type: "tool_start", id, name: "WebSearch", input: { query } },
    { type: "tool_end", id, ok: true, output: "" },
  ]
}

/**
 * Turns what Codex reports during one turn into the engine's events. `outputs`
 * has what our tools answered, by call: Codex's version of that also has the
 * texts that were handed over with it.
 */
export function createTranslator(outputs = new Map<string, string>()) {
  /** Messages whose text has already come in as a stream. */
  const streamed = new Set<string>()

  function started(item: Item): TurnEvent[] {
    if (!HARMLESS_ITEMS.has(item.type)) {
      throw new Error(`Refusing to run: Codex used its own ${item.type}`)
    }
    if (item.type !== "dynamicToolCall") {
      return []
    }
    const { tool, arguments: input } = toolCallSchema.parse(item)
    return [{ type: "tool_start", id: item.id, name: tool, input }]
  }

  function completed(item: Item): TurnEvent[] {
    switch (item.type) {
      case "agentMessage": {
        const delta = messageSchema.parse(item).text
        return [
          ...(streamed.has(item.id) || !delta
            ? []
            : [{ type: "text" as const, delta }]),
          { type: "text_end" },
          { type: "step_end" },
        ]
      }
      case "dynamicToolCall":
        return [toolEnd(item, outputs.get(item.id))]
      case "webSearch":
        return webSearch(item)
      default:
        return []
    }
  }

  function turnEnd(params: unknown): TurnEvent[] {
    const { status, error } = turnEndSchema.parse(params).turn
    if (status === "completed") {
      return [{ type: "finished" }]
    }
    const reported = error ?? { message: `The turn was ${status}` }
    const failure = explainFailure(reported)
    return [
      { type: "failed", failure: { ...failure, code: failure.code ?? status } },
    ]
  }

  return function translate({
    method,
    params,
  }: CodexNotification): TurnEvent[] {
    switch (method) {
      case "item/started":
        return started(itemEventSchema.parse(params).item)
      case "item/completed":
        return completed(itemEventSchema.parse(params).item)
      case "item/agentMessage/delta": {
        const { itemId, delta } = deltaSchema.parse(params)
        streamed.add(itemId)
        return [{ type: "text", delta }]
      }
      case "turn/completed":
        return turnEnd(params)
      default:
        return []
    }
  }
}

/** Why a request to the model failed that Codex makes again, if it does. */
export function readRetry({ method, params }: CodexNotification) {
  const parsed = method === "error" ? retrySchema.safeParse(params) : null
  return parsed?.success ? errorFacts(parsed.data.error) : null
}

/** What one request to the model used, when that is what Codex reports. */
export function readUsage({ method, params }: CodexNotification) {
  if (method !== "thread/tokenUsage/updated") {
    return null
  }
  const { turnId, tokenUsage } = usageSchema.parse(params)
  const { last } = tokenUsage
  // OpenAI counts cached tokens as part of the input; edamame does not.
  const tokens: TokenCounts = {
    inputTokens: Math.max(
      0,
      last.inputTokens - last.cachedInputTokens - last.cacheWriteInputTokens,
    ),
    outputTokens: last.outputTokens,
    cacheReadTokens: last.cachedInputTokens,
    cacheWrite5mTokens: last.cacheWriteInputTokens,
    cacheWrite1hTokens: 0,
  }
  return { turnId, tokens, contextTokens: last.inputTokens }
}
