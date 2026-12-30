import { PEA_NAME_MAX } from "@edamame/shared/peas"
import { TAPBACKS } from "@edamame/shared/thread"
import { usagePeriodSchema, type UsageTotals } from "@edamame/shared/usage"
import { z } from "zod"

import { NotFoundError } from "../../lib/errors"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"

function describeTotals(totals: UsageTotals) {
  const count = (value: number) => value.toLocaleString("en-US")
  return `${count(totals.totalTokens)} tokens in ${count(totals.requests)} requests (input ${count(totals.inputTokens)}, output ${count(totals.outputTokens)}, cache read ${count(totals.cacheReadTokens)}, cache write ${count(totals.cacheWriteTokens)}), about $${totals.estCostUsd.toFixed(4)}`
}

/** Tools about the peas themselves: family, usage and tapbacks. */
export function createFamilyTools({ pea }: ToolContext, deps: ToolDeps) {
  const { peas, roster, usage, thread, threadRepo } = deps
  return [
    defineTool(
      "pea_create",
      "Sprout a new pea with its own thread and memory. Leave out the name and personality to let them be a surprise. Only when the user wants one.",
      {
        name: z.string().trim().min(1).max(PEA_NAME_MAX).optional(),
        purpose: z.string().max(2000).optional().describe("Its job, if any"),
        personality: z.string().max(4000).optional(),
        intro: z
          .string()
          .max(1000)
          .optional()
          .describe("What the new pea should say first"),
      },
      async ({ name, purpose, personality, intro }) => {
        const created = await peas.create(
          {
            ...(name === undefined ? {} : { name }),
            ...(purpose === undefined ? {} : { purpose }),
            ...(personality === undefined ? {} : { personality }),
          },
          {
            createdBy: "pea",
            parent: await roster.require(pea.id),
            ...(intro === undefined ? {} : { intro }),
          },
        )
        return `Sprouted ${created.name} (${created.tagline || "no tagline"}). They are texting hello in their own thread.`
      },
    ),
    defineTool("pea_list", "List all peas.", {}, async () => {
      const all = await roster.list()
      return all
        .map((other) => {
          const you = other.id === pea.id ? " (you)" : ""
          const about = other.purpose || other.tagline || "no job in particular"
          return `${other.name}${you}: ${about}. Folder /peas/${other.slug}, ${other.status}`
        })
        .join("\n")
    }),
    defineTool(
      "usage_report",
      "Tokens used and what they would cost at API list prices. An estimate: a subscription is not billed per token.",
      {
        scope: z
          .enum(["me", "all"])
          .optional()
          .describe("Yourself (default) or all peas"),
        period: usagePeriodSchema.optional().describe("Default 7d"),
      },
      async ({ scope = "me", period = "7d" }) => {
        const summary = await usage.summary(
          period,
          scope === "me" ? pea.id : null,
        )
        return [
          `${scope === "me" ? "You" : "All peas"}, ${period}: ${describeTotals(summary.totals)}`,
          ...(scope === "all"
            ? summary.byPea.map(
                (row) => `${row.name}: ${describeTotals(row.totals)}`,
              )
            : []),
          ...summary.byKind.map(
            (row) => `for ${row.kind}: ${describeTotals(row.totals)}`,
          ),
        ].join("\n")
      },
    ),
    defineTool(
      "react",
      "Put a tapback on the user's latest message.",
      { emoji: z.enum(TAPBACKS) },
      async ({ emoji }) => {
        const latest = await threadRepo.latestMessage(pea.id, "user")
        if (!latest) {
          throw new NotFoundError("A message to react to")
        }
        await thread.react(latest.id, "pea", emoji)
        return "Done"
      },
    ),
  ]
}
