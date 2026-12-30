import { z } from "zod"

/**
 * Logins: what a pea needs to sign in somewhere, typed by the user into a
 * private form and entered on the screen by the server. The values never
 * reach a pea, a thread, an event or a log, and are hidden in the pictures a
 * pea gets of the screen. Nothing in this file carries one except
 * `fillLoginInputSchema`, on its way in.
 */

/**
 * "password" is only ever typed into a password box. "code" is as secret, but
 * sites often ask for it in a plain box: a PIN, a one-time code, a token.
 */
export const LOGIN_FIELD_KINDS = ["text", "password", "code"] as const

export const LOGIN_LABEL_MAX = 40
export const LOGIN_FIELDS_MAX = 6
export const LOGIN_VALUE_MAX = 500

export const loginFieldSchema = z.object({
  /** Unique within one login: "username", "password", "code". */
  key: z.string(),
  /** What the form calls it: "Email", "Password". */
  label: z.string(),
  kind: z.enum(LOGIN_FIELD_KINDS),
})
export type LoginField = z.infer<typeof loginFieldSchema>

export const LOGIN_REQUEST_STATUSES = ["waiting", "filled", "declined"] as const

/** A pea asking for a login. Rides on a "needs_login" message. */
export const loginRequestSchema = z.object({
  /** The page's host as the server read it from the browser: "github.com". */
  site: z.string(),
  fields: z.array(loginFieldSchema),
  status: z.enum(LOGIN_REQUEST_STATUSES),
  /** True once filled in with "save for next time" ticked. */
  saved: z.boolean(),
  answeredAt: z.number().nullable(),
})
export type LoginRequest = z.infer<typeof loginRequestSchema>

export const fillLoginInputSchema = z.object({
  /** One value per field key of the request, all of them. */
  values: z.record(z.string(), z.string().min(1).max(LOGIN_VALUE_MAX)),
  /** Keep it for next time. Otherwise it is forgotten soon after use. */
  save: z.boolean(),
})
export type FillLoginInput = z.infer<typeof fillLoginInputSchema>

/** A kept login, as the user sees it in settings. One per site. */
export const savedLoginSchema = z.object({
  id: z.string(),
  site: z.string(),
  fields: z.array(loginFieldSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
  lastUsedAt: z.number().nullable(),
})
export type SavedLogin = z.infer<typeof savedLoginSchema>
