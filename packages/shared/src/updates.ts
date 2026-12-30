import { z } from "zod"

/** A release of edamame, as people install it. */
export const releaseSchema = z.object({
  /** Without the "v", like "0.2.0". */
  version: z.string(),
  /** Its page, which says what is new. */
  url: z.string(),
  publishedAt: z.number().nullable(),
})
export type Release = z.infer<typeof releaseSchema>

/**
 * `installing`: the server is fetching the release and restarts when it is in,
 * so the stream drops and the next bootstrap has the new `current`.
 * `failed`: the last try did not go through; nothing was changed.
 */
export const updateStateSchema = z.enum(["idle", "installing", "failed"])
export type UpdateState = z.infer<typeof updateStateSchema>

/** Whether there is a newer edamame than the one that runs. */
export const updateStatusSchema = z.object({
  /** The release that runs. Null when it was built from a clone. */
  current: z.string().nullable(),
  /** A newer one. Null: there is none, or nobody could look. */
  latest: releaseSchema.nullable(),
  /** False: the user has to run `edamame update` on the machine themselves. */
  canInstall: z.boolean(),
  state: updateStateSchema,
})
export type UpdateStatus = z.infer<typeof updateStatusSchema>

/** What the user types on the machine when the server cannot do it. */
export const UPDATE_COMMAND = "edamame update"
