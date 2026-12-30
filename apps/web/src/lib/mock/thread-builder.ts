import type { Activity, Message, ThreadItem } from "@edamame/shared/thread"

let lastSeq = 1000
let lastId = 0

export function nextSeq() {
  lastSeq += 1
  return lastSeq
}

export function nextId(prefix: string) {
  lastId += 1
  return `${prefix}-${String(lastId)}`
}

export function messageItem(
  peaId: string,
  fields: Partial<Message> & Pick<Message, "role" | "text">,
): ThreadItem {
  return {
    type: "message",
    seq: nextSeq(),
    message: {
      id: nextId("msg"),
      peaId,
      attachments: [],
      reactions: [],
      status: "complete",
      noteKind: null,
      helpDoneAt: null,
      login: null,
      approval: null,
      finds: null,
      turnId: null,
      createdAt: Date.now(),
      ...fields,
    },
  }
}

export function activityItem(
  peaId: string,
  fields: Partial<Activity> & Pick<Activity, "kind" | "tool" | "title">,
): ThreadItem {
  const startedAt = fields.startedAt ?? Date.now()
  return {
    type: "activity",
    seq: nextSeq(),
    activity: {
      id: nextId("act"),
      peaId,
      turnId: "turn-seed",
      input: {},
      outputPreview: null,
      imageUrl: null,
      status: "ok",
      startedAt,
      endedAt: startedAt + 1400,
      ...fields,
    },
  }
}

/** Writes a thread in order, moving a clock forward a little each time. */
export function createThreadWriter(peaId: string) {
  const items: ThreadItem[] = []
  let clock = 0
  const STEP_MS = 14_000
  const writer = {
    items,
    at(time: number) {
      clock = time
      return writer
    },
    you(text: string, fields: Partial<Message> = {}) {
      return writer.message({ role: "user", text, ...fields })
    },
    pea(...texts: string[]) {
      for (const text of texts) {
        writer.message({ role: "pea", text })
      }
      return writer
    },
    note(
      text: string,
      noteKind: Message["noteKind"],
      fields: Partial<Message> = {},
    ) {
      return writer.message({ role: "system", text, noteKind, ...fields })
    },
    message(fields: Partial<Message> & Pick<Message, "role" | "text">) {
      clock += STEP_MS
      items.push(messageItem(peaId, { createdAt: clock, ...fields }))
      return writer
    },
    did(
      kind: Activity["kind"],
      tool: string,
      title: string,
      input: unknown,
      outputPreview: string,
      imageUrl: string | null = null,
    ) {
      clock += STEP_MS
      const fields = { kind, tool, title, input, outputPreview, imageUrl }
      items.push(activityItem(peaId, { ...fields, startedAt: clock }))
      return writer
    },
  }
  return writer
}
