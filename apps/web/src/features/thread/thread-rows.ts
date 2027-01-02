import type { Activity, Message, ThreadItem } from "@edamame/shared/thread"

import type { OutboxEntry } from "@/lib/live/outbox"

/** A pause this long gets its own date line, like Messages. */
export const TIME_BREAK_MS = 60 * 60 * 1000

export interface BubbleRow {
  type: "bubble"
  key: string
  seq: number | null
  message: Message
  /** Outgoing messages the server hasn't confirmed yet. */
  outbox: OutboxEntry | null
  isFirst: boolean
  /** The last of a group wears the tail. */
  isLast: boolean
  isDelivered: boolean
}

export interface NoteRow {
  type: "note"
  key: string
  message: Message
  /** The user has written since. */
  isAnswered: boolean
}

export type ThreadRow =
  | { type: "time"; key: string; at: number }
  | NoteRow
  | { type: "activities"; key: string; activities: Activity[] }
  | BubbleRow

function startedAt(item: ThreadItem) {
  return item.type === "message"
    ? item.message.createdAt
    : item.activity.startedAt
}

function isSameDay(a: number, b: number) {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

function needsTimeLine(previous: number | null, at: number) {
  return (
    previous === null ||
    at - previous >= TIME_BREAK_MS ||
    !isSameDay(previous, at)
  )
}

/** A reply with nothing in it yet: the typing peas stand in for it. */
function isBlank(message: Message) {
  return (
    message.role === "pea" &&
    message.text.trim() === "" &&
    message.attachments.length === 0 &&
    message.finds === null
  )
}

function outboxMessage(entry: OutboxEntry, peaId: string): Message {
  return {
    id: `local-${String(entry.localId)}`,
    peaId,
    role: "user",
    text: entry.text,
    attachments: entry.attachments,
    reactions: [],
    status: "complete",
    noteKind: null,
    helpDoneAt: null,
    login: null,
    approval: null,
    finds: null,
    turnId: null,
    createdAt: entry.createdAt,
  }
}

function bubble(
  message: Message,
  seq: number | null,
  outbox: OutboxEntry | null = null,
): BubbleRow {
  return {
    type: "bubble",
    key: message.id,
    seq,
    message,
    outbox,
    isFirst: true,
    isLast: true,
    isDelivered: false,
  }
}

function noteRow(message: Message): NoteRow {
  return { type: "note", key: message.id, message, isAnswered: false }
}

function isFromUser(row: ThreadRow) {
  return row.type === "bubble" && row.message.role === "user"
}

/** Notes from before the user's last message. */
function markAnswered(rows: ThreadRow[]) {
  for (const row of rows.slice(0, rows.findLastIndex(isFromUser) + 1)) {
    if (row.type === "note") {
      row.isAnswered = true
    }
  }
}

/** Neighbouring bubbles from the same side join into one group. */
function joinGroups(rows: ThreadRow[]) {
  let previous: ThreadRow | null = null
  for (const row of rows) {
    if (
      row.type === "bubble" &&
      previous?.type === "bubble" &&
      previous.outbox?.status !== "failed" &&
      previous.message.role === row.message.role
    ) {
      previous.isLast = false
      row.isFirst = false
    }
    previous = row
  }
}

function markDelivered(rows: ThreadRow[]) {
  const lastSent = rows.findLast(isFromUser)
  if (lastSent?.type === "bubble") {
    lastSent.isDelivered = lastSent.outbox === null
  }
}

/** Turns the raw thread into what's drawn, top to bottom. */
export function buildThreadRows(
  items: ThreadItem[],
  outbox: OutboxEntry[] = [],
  peaId = "",
): ThreadRow[] {
  const rows: ThreadRow[] = []
  let previousAt: number | null = null

  function addTimeLine(at: number, key: string) {
    if (needsTimeLine(previousAt, at)) {
      rows.push({ type: "time", key: `time-${key}`, at })
    }
    previousAt = at
  }

  // A failed text stays where it was sent. Appending it at the end can put
  // every newer message a whole screen above the bottom.
  let next = 0
  function addOutgoingBefore(seq: number) {
    let entry = outbox[next]
    while (entry && (entry.afterSeq ?? 0) < seq) {
      const message = outboxMessage(entry, peaId)
      addTimeLine(message.createdAt, message.id)
      rows.push(bubble(message, null, entry))
      next += 1
      entry = outbox[next]
    }
  }

  for (const item of items) {
    addOutgoingBefore(item.seq)
    if (item.type === "message" && isBlank(item.message)) {
      continue
    }
    const at = startedAt(item)
    if (item.type === "activity") {
      const last = rows.at(-1)
      if (last?.type === "activities") {
        last.activities.push(item.activity)
        previousAt = at
        continue
      }
      addTimeLine(at, item.activity.id)
      rows.push({
        type: "activities",
        key: item.activity.id,
        activities: [item.activity],
      })
      continue
    }
    addTimeLine(at, item.message.id)
    rows.push(
      item.message.role === "system"
        ? noteRow(item.message)
        : bubble(item.message, item.seq),
    )
  }
  addOutgoingBefore(Infinity)
  joinGroups(rows)
  markDelivered(rows)
  markAnswered(rows)
  return rows
}
