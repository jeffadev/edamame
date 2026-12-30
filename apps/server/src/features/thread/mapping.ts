import type { Activity, Message, ThreadItem } from "@edamame/shared/thread"

import type { ThreadRow } from "./table"

function toMessage(row: ThreadRow): Message {
  return {
    id: row.id,
    peaId: row.peaId,
    role: row.role ?? "system",
    text: row.text,
    attachments: row.attachments,
    reactions: row.reactions,
    status: row.status as Message["status"],
    noteKind: row.noteKind,
    turnId: row.turnId,
    helpDoneAt: row.helpDoneAt,
    login: row.login,
    approval: row.approval,
    finds: row.finds,
    createdAt: row.createdAt,
  }
}

function toActivity(row: ThreadRow): Activity {
  return {
    id: row.id,
    peaId: row.peaId,
    turnId: row.turnId ?? "",
    kind: row.kind ?? "other",
    tool: row.tool ?? "",
    title: row.title ?? "",
    input: row.input,
    outputPreview: row.outputPreview,
    imageUrl: row.imageUrl,
    status: row.status as Activity["status"],
    startedAt: row.createdAt,
    endedAt: row.endedAt,
  }
}

export function toThreadItem(row: ThreadRow): ThreadItem {
  return row.type === "message"
    ? { type: "message", seq: row.seq, message: toMessage(row) }
    : { type: "activity", seq: row.seq, activity: toActivity(row) }
}
