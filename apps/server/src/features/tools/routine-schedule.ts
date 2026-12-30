import type { RoutineSchedule } from "@edamame/shared/routines"
import { ROUTINE_MIN_INTERVAL_MINUTES } from "@edamame/shared/routines"
import { Cron } from "croner"
import { z } from "zod"

import { BadRequestError } from "../../lib/errors"

const MINUTE = 60_000

/** Flat fields: easier for a model to fill in than a tagged union. */
export const scheduleFields = {
  cron: z
    .string()
    .optional()
    .describe("Five-field cron in the user's timezone, e.g. 0 8 * * 1-5"),
  every_minutes: z.number().int().min(ROUTINE_MIN_INTERVAL_MINUTES).optional(),
  in_minutes: z
    .number()
    .min(0)
    .optional()
    .describe("Once, this many minutes from now"),
  at: z
    .string()
    .optional()
    .describe("Once, at this local date and time, e.g. 2027-01-05T09:30"),
}

type ScheduleFields = z.infer<z.ZodObject<typeof scheduleFields>>

/** Null when no schedule field is given. */
export function readSchedule(
  fields: ScheduleFields,
  timezone: string,
  now: number,
): RoutineSchedule | null {
  const { cron, every_minutes, in_minutes, at } = fields
  const given = [cron, every_minutes, in_minutes, at].filter(
    (value) => value !== undefined,
  )
  if (given.length > 1) {
    throw new BadRequestError(
      "Give only one of cron, every_minutes, in_minutes or at",
    )
  }
  if (cron !== undefined) {
    return { kind: "cron", cron, timezone }
  }
  if (every_minutes !== undefined) {
    return { kind: "interval", everyMinutes: every_minutes }
  }
  if (in_minutes !== undefined) {
    return { kind: "once", at: now + Math.max(1, in_minutes * MINUTE) }
  }
  return at === undefined
    ? null
    : { kind: "once", at: parseLocalTime(at, timezone, now) }
}

function parseLocalTime(at: string, timezone: string, now: number) {
  let time: number | undefined
  try {
    time = new Cron(at, { timezone }).nextRun(new Date(now))?.getTime()
  } catch {
    throw new BadRequestError(`"${at}" is not a date and time I can read`)
  }
  if (time === undefined) {
    throw new BadRequestError("That time has already passed")
  }
  return time
}
