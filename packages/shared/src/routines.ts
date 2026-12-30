import { z } from "zod"

export const ROUTINE_TITLE_MAX = 80
export const ROUTINE_PROMPT_MAX = 4000
export const ROUTINE_MIN_INTERVAL_MINUTES = 5

export const routineScheduleSchema = z.discriminatedUnion("kind", [
  /** Standard 5-field cron, evaluated in `timezone` (IANA name). */
  z.object({
    kind: z.literal("cron"),
    cron: z.string().min(1).max(120),
    timezone: z.string().min(1).max(64),
  }),
  z.object({
    kind: z.literal("interval"),
    everyMinutes: z.number().int().min(ROUTINE_MIN_INTERVAL_MINUTES),
  }),
  /** Fires once at this epoch-ms time, then disables itself. */
  z.object({ kind: z.literal("once"), at: z.number() }),
])
export type RoutineSchedule = z.infer<typeof routineScheduleSchema>

/** silent: the pea ran but chose not to message (nothing worth saying). */
export const ROUTINE_RUN_STATUSES = ["ok", "silent", "error"] as const

export const routineSchema = z.object({
  id: z.string(),
  peaId: z.string(),
  title: z.string(),
  /** What the pea is told to do each time it fires. */
  prompt: z.string(),
  schedule: routineScheduleSchema,
  /** Server-rendered, e.g. "Every weekday at 8:00 AM". */
  scheduleText: z.string(),
  enabled: z.boolean(),
  createdBy: z.enum(["user", "pea"]),
  lastRunAt: z.number().nullable(),
  lastStatus: z.enum(ROUTINE_RUN_STATUSES).nullable(),
  nextRunAt: z.number().nullable(),
  runCount: z.number().int(),
  createdAt: z.number(),
})
export type Routine = z.infer<typeof routineSchema>

export const createRoutineInputSchema = z.object({
  peaId: z.string(),
  title: z.string().trim().min(1).max(ROUTINE_TITLE_MAX),
  prompt: z.string().trim().min(1).max(ROUTINE_PROMPT_MAX),
  schedule: routineScheduleSchema,
  enabled: z.boolean().optional(),
})
export type CreateRoutineInput = z.infer<typeof createRoutineInputSchema>

export const updateRoutineInputSchema = z.object({
  title: z.string().trim().min(1).max(ROUTINE_TITLE_MAX).optional(),
  prompt: z.string().trim().min(1).max(ROUTINE_PROMPT_MAX).optional(),
  schedule: routineScheduleSchema.optional(),
  enabled: z.boolean().optional(),
})
export type UpdateRoutineInput = z.infer<typeof updateRoutineInputSchema>
