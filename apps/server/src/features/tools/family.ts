import { PEA_NAME_MAX } from "@edamame/shared/peas"
import { TAPBACKS } from "@edamame/shared/thread"
import { usagePeriodSchema, type UsageTotals } from "@edamame/shared/usage"
import { z } from "zod"

import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors"
import type { ToolContext } from "../engine/turn"
import { pickPea } from "../peas/match"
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
    defineTool(
      "pea_update",
      "Change a pea: its name, tagline, personality, purpose or look. Works on yourself too. Give only what changes, and change only what the user asked for. A pea whose personality or purpose you change lives by the new one from its next text on.",
      {
        pea: z
          .string()
          .trim()
          .min(1)
          .describe("Its name now, as in pea_list. Your own for yourself"),
        name: z
          .string()
          .trim()
          .min(1)
          .max(PEA_NAME_MAX)
          .optional()
          .describe("The new name"),
        tagline: z.string().trim().max(120).optional(),
        personality: z.string().trim().max(4000).optional(),
        purpose: z.string().trim().max(2000).optional(),
        new_look: z
          .boolean()
          .optional()
          .describe(
            "true for another face and colour. They are picked for you, unlike those of the other peas",
          ),
      },
      async ({ pea: wanted, new_look: wantsLook = false, ...changes }) => {
        const all = await roster.list()
        const target = pickPea(all, wanted)
        const fields = Object.keys(changes)
        if (fields.length === 0 && !wantsLook) {
          throw new BadRequestError(
            "Say what to change: name, tagline, personality, purpose or look.",
          )
        }
        const { name } = changes
        const wantedName = name?.toLowerCase()
        if (
          all.some(
            (other) =>
              other.id !== target.id && other.name.toLowerCase() === wantedName,
          )
        ) {
          throw new ConflictError(
            `Another pea is called ${name ?? ""} already. Pick another name, or rename that one first.`,
          )
        }
        const after = fields.length
          ? await peas.update(target.id, changes)
          : target
        if (wantsLook) {
          await peas.refreshLook(target.id)
        }
        const who = target.id === pea.id ? "You are" : `${target.name} is`
        const renamed = after.name === target.name ? [] : ["name"]
        const rest = [
          ...fields.filter((field) => field !== "name"),
          ...(wantsLook ? ["look"] : []),
        ]
        return [
          ...renamed.map(() => `${who} now called ${after.name}.`),
          ...(rest.length ? [`Changed: ${rest.join(", ")}.`] : []),
          ...(renamed.length + rest.length
            ? []
            : ["That is its name already."]),
        ].join(" ")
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
