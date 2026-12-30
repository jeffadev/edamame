import {
  type Routine,
  ROUTINE_PROMPT_MAX,
  ROUTINE_TITLE_MAX,
} from "@edamame/shared/routines"
import { z } from "zod"

import { BadRequestError } from "../../lib/errors"
import { formatMoment } from "../../lib/time"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { readSchedule, scheduleFields } from "./routine-schedule"

const title = z.string().trim().min(1).max(ROUTINE_TITLE_MAX)
const prompt = z
  .string()
  .trim()
  .min(1)
  .max(ROUTINE_PROMPT_MAX)
  .describe("What you should do each time, written to yourself")

function describe(routine: Routine, timezone: string) {
  const next =
    routine.nextRunAt === null
      ? "not scheduled"
      : `next ${formatMoment(routine.nextRunAt, timezone)}`
  const state = routine.enabled ? next : "off"
  return `${routine.id} · ${routine.title} · ${routine.scheduleText} · ${state}`
}

export function createRoutineTools({ pea }: ToolContext, deps: ToolDeps) {
  const { routines, settings } = deps
  return [
    defineTool(
      "routine_create",
      "Give yourself a routine: a prompt that comes back to you on a schedule or once. This is how you do things later, such as reminders.",
      { title, prompt, ...scheduleFields },
      async (args) => {
        const { timezone } = await settings.get()
        const schedule = readSchedule(args, timezone, Date.now())
        if (!schedule) {
          throw new BadRequestError(
            "Say when: cron, every_minutes, in_minutes or at",
          )
        }
        const routine = await routines.create(
          { peaId: pea.id, title: args.title, prompt: args.prompt, schedule },
          "pea",
        )
        return `Created ${describe(routine, timezone)}`
      },
    ),
    defineTool("routine_list", "List your routines.", {}, async () => {
      const { timezone } = await settings.get()
      const all = await routines.list(pea.id)
      return all.length
        ? all.map((r) => `${describe(r, timezone)}\n  ${r.prompt}`).join("\n")
        : "No routines yet."
    }),
    defineTool(
      "routine_update",
      "Change one of your routines, or turn it on or off.",
      {
        id: z.string(),
        title: title.optional(),
        prompt: prompt.optional(),
        enabled: z.boolean().optional(),
        ...scheduleFields,
      },
      async (args) => {
        const { timezone } = await settings.get()
        const schedule = readSchedule(args, timezone, Date.now())
        const routine = await routines.update(
          args.id,
          {
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(args.prompt === undefined ? {} : { prompt: args.prompt }),
            ...(args.enabled === undefined ? {} : { enabled: args.enabled }),
            ...(schedule ? { schedule } : {}),
          },
          pea.id,
        )
        return `Updated ${describe(routine, timezone)}`
      },
    ),
    defineTool(
      "routine_delete",
      "Delete one of your routines.",
      { id: z.string() },
      async ({ id }) => `Deleted ${(await routines.remove(id, pea.id)).title}`,
    ),
  ]
}
