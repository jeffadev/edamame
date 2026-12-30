import { z } from "zod"

/** What can go wrong, as edamame tells it apart. */
export const PROBLEM_KINDS = [
  "turn_ended_early",
  "turn_failed",
  "turn_retried",
  "turn_timed_out",
  "turn_interrupted",
  "turn_quiet",
  "tools_cut_off",
  "tool_slow",
  "tool_crashed",
  "internal_error",
  "request_failed",
  "server_crashed",
  "web_error",
] as const
export type ProblemKind = (typeof PROBLEM_KINDS)[number]

/** Where in the web app something was caught. */
export const WEB_PLACES = ["web.error", "web.rejection", "web.screen"] as const
export type WebPlace = (typeof WEB_PLACES)[number]

/** Something that went wrong, as kept on this machine. */
export const problemSchema = z.object({
  id: z.string(),
  firstSeenAt: z.number(),
  lastSeenAt: z.number(),
  /** How often it happened between those two. */
  count: z.number().int(),
  source: z.enum(["server", "web"]),
  /** A warning has a known cause, or did no harm. */
  level: z.enum(["error", "warning"]),
  /** One of `PROBLEM_KINDS`, or one this page does not know yet. */
  kind: z.string(),
  where: z.string(),
  errorName: z.string().nullable(),
  message: z.string().nullable(),
  stack: z.string().nullable(),
  /** The last lines the CLI wrote about itself. */
  stderr: z.string().nullable(),
  /** Facts about the moment, such as the model. Never any content. */
  context: z.record(z.string(), z.unknown()),
  peaId: z.string().nullable(),
  turnId: z.string().nullable(),
  /** When a report of it left this machine, if it did. */
  sharedAt: z.number().nullable(),
  /** All that a shared report of it has, whether or not one is ever sent. */
  report: z.record(z.string(), z.unknown()),
})
export type Problem = z.infer<typeof problemSchema>

export const webProblemInputSchema = z.object({
  where: z.enum(WEB_PLACES),
  name: z.string(),
  message: z.string(),
  stack: z.string().nullable(),
})
export type WebProblemInput = z.infer<typeof webProblemInputSchema>
