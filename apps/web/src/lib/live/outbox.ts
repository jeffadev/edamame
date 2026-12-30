import type { Attachment, ThreadItem } from "@edamame/shared/thread"

const SAME_MESSAGE_WINDOW_MS = 10 * 60 * 1000

/** A message on its way out: shown right away, before the server has it. */
export interface OutboxEntry {
  localId: string
  text: string
  attachments: Attachment[]
  createdAt: number
  status: "sending" | "failed"
}

/**
 * The server announces our own message over the event stream, often before the
 * POST answers. Drop the matching placeholder so it never shows twice.
 */
export function settleOutbox(entries: OutboxEntry[], item: ThreadItem) {
  if (item.type !== "message" || item.message.role !== "user") {
    return entries
  }
  const { text, attachments, createdAt } = item.message
  const index = entries.findIndex(
    (entry) =>
      entry.status === "sending" &&
      entry.text.trim() === text.trim() &&
      entry.attachments.length === attachments.length &&
      // Allows for clocks that disagree, but not for last week's "ok".
      Math.abs(createdAt - entry.createdAt) < SAME_MESSAGE_WINDOW_MS,
  )
  return index === -1 ? entries : entries.toSpliced(index, 1)
}
