import { z } from "zod"

import { cliIdSchema, modelInfoSchema, peaModelSchema } from "./models.ts"
import { peaSchema } from "./peas.ts"
import { computerStatusSchema } from "./computer.ts"
import { updateStatusSchema } from "./updates.ts"

/** The name until the user gives theirs: the web app asks while it is this. */
export const DEFAULT_USER_NAME = "friend"
export const USER_NAME_MAX = 40

export const settingsSchema = z.object({
  /** What the peas call the user. */
  userName: z.string(),
  /** IANA timezone, used for timestamps the peas see and for routines. */
  timezone: z.string(),
  /** Model for newly sprouted peas. */
  defaultModel: peaModelSchema,
  maxPeas: z.number().int(),
  /** Whether reports of problems are sent to the people who make edamame. */
  shareDiagnostics: z.boolean().default(false),
  /** False when this install has nowhere to send them, or it is turned off. */
  canShareDiagnostics: z.boolean().default(false),
})
export type Settings = z.infer<typeof settingsSchema>

export const updateSettingsInputSchema = z.object({
  userName: z.string().trim().min(1).max(USER_NAME_MAX).optional(),
  timezone: z.string().min(1).max(64).optional(),
  defaultModel: peaModelSchema.optional(),
  shareDiagnostics: z.boolean().optional(),
})
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>

/** Whether one of the CLIs on the host is usable. Drives the setup card. */
export const cliHealthSchema = z.object({
  id: cliIdSchema,
  /** Its name, e.g. "Claude". */
  label: z.string(),
  installed: z.boolean(),
  version: z.string().nullable(),
  loggedIn: z.boolean(),
  /** What to tell the user when something is off. */
  hint: z.string().nullable(),
})
export type CliHealth = z.infer<typeof cliHealthSchema>

/** One call that gives the web app everything it needs to paint. */
export const bootstrapSchema = z.object({
  settings: settingsSchema,
  peas: z.array(peaSchema),
  computer: computerStatusSchema,
  models: z.array(modelInfoSchema),
  /** One per CLI edamame knows, in the order of `CLIS`. */
  clis: z.array(cliHealthSchema),
  /**
   * The Claude entry of `clis` again. Pages opened before `clis` existed stay
   * open across deploys and refuse a bootstrap without it. The server still
   * sends it; nothing new reads it.
   */
  claude: cliHealthSchema.optional(),
  serverVersion: z.string(),
  /** Missing from servers that do not look for releases yet. */
  update: updateStatusSchema.optional(),
})
export type Bootstrap = z.infer<typeof bootstrapSchema>

export const loginInputSchema = z.object({
  passcode: z.string().min(1).max(200),
})
export type LoginInput = z.infer<typeof loginInputSchema>

export const authStateSchema = z.object({
  /** False when the server runs with auth turned off. */
  required: z.boolean(),
  authenticated: z.boolean(),
})
export type AuthState = z.infer<typeof authStateSchema>
