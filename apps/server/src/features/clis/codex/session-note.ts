import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { z } from "zod"

const noteSchema = z.object({ sessionId: z.string(), tools: z.string() })
export type SessionNote = z.infer<typeof noteSchema>

function noteFile(home: string) {
  return join(home, "session.json")
}

/** Remembers which tools the latest session was started with. */
export async function saveSessionNote(home: string, note: SessionNote) {
  await writeFile(noteFile(home), JSON.stringify(note), { mode: 0o600 })
}

/**
 * Whether a session still has the tools of today. Codex fixes them when a
 * session starts, so after an update of edamame a session can be out of date.
 */
export async function hasSameTools(home: string, note: SessionNote) {
  try {
    const text = await readFile(noteFile(home), "utf8")
    const saved = noteSchema.parse(JSON.parse(text))
    return saved.sessionId === note.sessionId && saved.tools === note.tools
  } catch {
    return false
  }
}
