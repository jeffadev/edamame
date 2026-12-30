import { MEMORY_KINDS, MEMORY_TEXT_MAX } from "@edamame/shared/memories"
import { z } from "zod"

import { formatMoment, localDate } from "../../lib/time"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"

const RECALL_HITS = 15
const MARK_PATTERN = /<\/?mark>/g

export function createMemoryTools({ pea }: ToolContext, deps: ToolDeps) {
  const { memory, thread, settings } = deps
  return [
    defineTool(
      "remember",
      "Save a lasting fact to your long-term memory, as one self-contained sentence.",
      {
        text: z.string().trim().min(1).max(MEMORY_TEXT_MAX),
        kind: z.enum(MEMORY_KINDS).optional(),
        pinned: z
          .boolean()
          .optional()
          .describe("Always keep it in view. Only for what truly matters."),
      },
      async (args) => {
        const input = {
          text: args.text,
          ...(args.kind === undefined ? {} : { kind: args.kind }),
          ...(args.pinned === undefined ? {} : { pinned: args.pinned }),
        }
        const saved = await memory.create(pea.id, input, "pea")
        return `Remembered (id ${saved.id})`
      },
    ),
    defineTool(
      "recall",
      "Search your memories and everything ever said in this thread. Use a few key words, not a sentence.",
      { query: z.string().trim().min(1).max(300) },
      async ({ query }) => {
        const { timezone, userName } = await settings.get()
        const facts = await memory.recall(pea.id, query)
        const hits = await thread.search(query, pea.id, "any", RECALL_HITS)
        const lines = [
          ...facts.map((fact) => `memory ${fact.id}: ${fact.text}`),
          ...hits.map((hit) => {
            const who = hit.role === "user" ? userName : "you"
            const text = hit.snippet.replace(MARK_PATTERN, "")
            return `[${formatMoment(hit.createdAt, timezone)}] ${who}: ${text}`
          }),
        ]
        return lines.length
          ? lines.join("\n")
          : "Nothing found. Other words may work."
      },
    ),
    defineTool(
      "memory_list",
      "Everything you remember right now, with ids and dates. For tidying up; to look something up, use recall.",
      {},
      async () => {
        const { timezone } = await settings.get()
        const all = await memory.list(pea.id)
        return all.length
          ? all
              .map(({ id, text, kind, pinned, updatedAt }) => {
                const pin = pinned ? ", pinned" : ""
                return `${id}: ${text} (${kind}${pin}, saved ${localDate(updatedAt, timezone)})`
              })
              .join("\n")
          : "No memories yet."
      },
    ),
    defineTool(
      "forget",
      "Delete one of your memories by its id.",
      { id: z.string() },
      async ({ id }) => {
        const gone = await memory.remove(id, pea.id)
        return `Forgot: ${gone.text}`
      },
    ),
  ]
}
