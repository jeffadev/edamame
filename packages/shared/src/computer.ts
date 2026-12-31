import { z } from "zod"

/**
 * The computer: one small Linux desktop (a browser, a terminal, a file
 * manager) that the peas share and use to get work done. It runs on the same
 * machine as the peas, in its own container. It is a tool, not a place: the
 * user never has to think about it.
 */
export const COMPUTER_STATES = [
  "missing",
  "building",
  "starting",
  "running",
  "stopped",
  "error",
] as const

export const computerStatusSchema = z.object({
  state: z.enum(COMPUTER_STATES),
  /** Human detail, e.g. build progress or the error. */
  detail: z.string().nullable(),
  runtime: z.enum(["podman", "docker"]).nullable(),
  image: z.string().nullable(),
  startedAt: z.number().nullable(),
  memoryBytes: z.number().nullable(),
  memoryLimitBytes: z.number().nullable(),
  cpuPercent: z.number().nullable(),
  /** Desktop size in pixels. Null until the desktop is up. */
  screen: z.object({ width: z.number(), height: z.number() }).nullable(),
  /** The peas using the screen right now, the latest to start last. */
  screenUserPeaIds: z.array(z.string()),
  /** The last of those. For web builds from before there could be several. */
  screenUserPeaId: z.string().nullable(),
})
export type ComputerStatus = z.infer<typeof computerStatusSchema>

export const COMPUTER_COMMAND_STATUSES = [
  "running",
  "ok",
  "error",
  "timeout",
] as const

/** One shell command a pea ran on the computer. Kept as a record. */
export const computerCommandSchema = z.object({
  id: z.string(),
  peaId: z.string(),
  peaName: z.string(),
  hue: z.number(),
  command: z.string(),
  cwd: z.string(),
  status: z.enum(COMPUTER_COMMAND_STATUSES),
  exitCode: z.number().nullable(),
  durationMs: z.number().nullable(),
  /** Trimmed combined stdout and stderr. */
  outputPreview: z.string(),
  startedAt: z.number(),
})
export type ComputerCommand = z.infer<typeof computerCommandSchema>
