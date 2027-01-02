import type { Attachment, ThreadItem } from "@edamame/shared/thread"

const SAME_MESSAGE_WINDOW_MS = 10 * 60 * 1000

/** A message on its way out: shown right away, before the server has it. */
export interface OutboxEntry {
  localId: number
  /** Last confirmed item this follows. Null while waiting for history. */
  afterSeq: number | null
  /** Last local id already issued when the user tapped retry. */
  retryAfterId?: number
  text: string
  attachments: Attachment[]
  createdAt: number
  status: "sending" | "failed"
}

/** The event stream can beat the POST, but doesn't know the local id. */
function matchingEntry(entries: OutboxEntry[], item: ThreadItem) {
  if (item.type !== "message" || item.message.role !== "user") {
    return -1
  }
  const { text, attachments, createdAt } = item.message
  return entries.findIndex(
    (entry) =>
      entry.status === "sending" &&
      (entry.afterSeq ?? 0) < item.seq &&
      entry.text.trim() === text.trim() &&
      entry.attachments.length === attachments.length &&
      // Allows for clocks that disagree, but not for last week's "ok".
      Math.abs(createdAt - entry.createdAt) < SAME_MESSAGE_WINDOW_MS,
  )
}

/** Replace a placeholder once, whichever way the confirmation arrived. */
export function settleOutbox(
  entries: OutboxEntry[],
  item: ThreadItem,
  localId?: number,
) {
  const index =
    localId === undefined
      ? matchingEntry(entries, item)
      : entries.findIndex((entry) => entry.localId === localId)
  const sent = entries[index]
  if (!sent) {
    return entries
  }
  // Texts sent while this one was in flight belong below it. A retry must
  // leave the other failures where they were.
  const through = sent.retryAfterId ?? sent.localId
  return entries
    .toSpliced(index, 1)
    .map((entry) =>
      entry.localId > through && (entry.afterSeq ?? 0) < item.seq
        ? { ...entry, afterSeq: item.seq }
        : entry,
    )
}
