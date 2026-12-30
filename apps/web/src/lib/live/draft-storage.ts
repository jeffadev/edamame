import { attachmentSchema } from "@edamame/shared/thread"
import { z } from "zod"

const KEY = "edamame.drafts"
const draftsSchema = z.record(
  z.string(),
  z.object({ text: z.string(), attachments: z.array(attachmentSchema) }),
)

export type StoredDrafts = z.infer<typeof draftsSchema>

/**
 * What is typed but not sent outlives a refresh, such as the one that brings
 * in a new version. Kept for this tab only; composer drafts and nothing else.
 */
export function loadDrafts(): StoredDrafts {
  try {
    const parsed = draftsSchema.safeParse(
      JSON.parse(sessionStorage.getItem(KEY) ?? "{}"),
    )
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

export function saveDrafts(drafts: StoredDrafts) {
  const kept = Object.fromEntries(
    Object.entries(drafts).filter(
      ([, draft]) => draft.text !== "" || draft.attachments.length > 0,
    ),
  )
  try {
    sessionStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Storage full or switched off: the draft just does not survive a refresh.
  }
}
