import type { Pea } from "@edamame/shared/peas"
import type { Activity, Message, ThreadItem } from "@edamame/shared/thread"
import type { UpdateStatus } from "@edamame/shared/updates"

export const PEA_ID = "pea-1"
/** Noon, local time, so a few hours either way stay on the same day. */
export const NOON = new Date(2026, 11, 30, 12, 0).getTime()

export function pea(fields: Partial<Pea> = {}): Pea {
  return {
    id: PEA_ID,
    name: "Mabel",
    slug: "mabel",
    tagline: "",
    personality: "",
    purpose: "",
    model: "claude-opus-5-6",
    avatarSeed: "seed",
    hue: 96,
    parentId: null,
    createdBy: "user",
    status: "idle",
    statusDetail: null,
    unreadCount: 0,
    lastMessage: null,
    pinned: false,
    createdAt: NOON,
    updatedAt: NOON,
    ...fields,
  }
}

export function message(
  seq: number,
  fields: Partial<Message> = {},
): Extract<ThreadItem, { type: "message" }> {
  return {
    type: "message",
    seq,
    message: {
      id: `m${String(seq)}`,
      peaId: PEA_ID,
      role: "pea",
      text: `message ${String(seq)}`,
      attachments: [],
      reactions: [],
      status: "complete",
      noteKind: null,
      helpDoneAt: null,
      login: null,
      approval: null,
      finds: null,
      turnId: null,
      createdAt: NOON + seq * 1000,
      ...fields,
    },
  }
}

export function activity(
  seq: number,
  fields: Partial<Activity> = {},
): Extract<ThreadItem, { type: "activity" }> {
  return {
    type: "activity",
    seq,
    activity: {
      id: `a${String(seq)}`,
      peaId: PEA_ID,
      turnId: "t1",
      kind: "computer",
      tool: "computer_exec",
      title: "ran `ls`",
      input: { command: "ls" },
      outputPreview: "",
      imageUrl: null,
      status: "ok",
      startedAt: NOON + seq * 1000,
      endedAt: NOON + seq * 1000 + 500,
      ...fields,
    },
  }
}

/** One pea asking another, as either thread has it. */
export function peaTalk(
  seq: number,
  name: string,
  { isAsker = true, ...fields }: Partial<Activity> & { isAsker?: boolean } = {},
) {
  const message = "When is it?"
  return activity(seq, {
    kind: "pea",
    tool: "pea_message",
    title: `communicated with ${name}`,
    input: isAsker ? { pea: name, message } : { from: name, message },
    outputPreview: "Tuesday",
    ...fields,
  })
}

/** 0.2.0 is out, 0.1.0 runs, and the server can fetch it itself. */
export function updateStatus(fields: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    current: "0.1.0",
    latest: {
      version: "0.2.0",
      url: "https://example.com/releases/v0.2.0",
      publishedAt: NOON,
    },
    canInstall: true,
    state: "idle",
    ...fields,
  }
}
