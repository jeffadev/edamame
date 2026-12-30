import { z } from "zod"

import { approvalSchema } from "./approvals"
import { loginRequestSchema } from "./logins"

/** Tapbacks, iMessage style, plus one of our own. */
export const TAPBACKS = ["❤️", "👍", "👎", "😂", "‼️", "❓", "🫛"] as const
export const tapbackSchema = z.enum(TAPBACKS)

export const reactionSchema = z.object({
  emoji: tapbackSchema,
  by: z.enum(["user", "pea"]),
  createdAt: z.number(),
})
export type Reaction = z.infer<typeof reactionSchema>

export const attachmentSchema = z.object({
  id: z.string(),
  kind: z.enum(["image", "file"]),
  name: z.string(),
  mime: z.string(),
  size: z.number().int(),
  /** Same-origin URL, e.g. /api/attachments/<id>. */
  url: z.string(),
})
export type Attachment = z.infer<typeof attachmentSchema>

/** One thing a pea found, as a card with a picture. */
export const findSchema = z.object({
  title: z.string(),
  /** Its own page, always http(s). */
  url: z.string(),
  /** As the page writes it, e.g. "$29.90". */
  price: z.string().nullable(),
  /** What to know about it: why this one, sizes left. */
  note: z.string().nullable(),
  /** Same-origin URL. Null when there was no picture to be had. */
  imageUrl: z.string().nullable(),
})
export type Find = z.infer<typeof findSchema>

export const MESSAGE_ROLES = ["user", "pea", "system"] as const
export const MESSAGE_STATUSES = [
  "streaming",
  "complete",
  "stopped",
  "error",
] as const

/**
 * role "system" messages are the small centred grey lines in a thread
 * ("Mabel sprouted Otis", "Routine · Morning briefing"), not bubbles.
 */
export const SYSTEM_NOTE_KINDS = [
  "routine_fired",
  "pea_sprouted",
  "pea_renamed",
  /**
   * The pea is stuck on a step only a person can do (a sign-in, a captcha, a
   * code). `text` says what it needs. Shown as a card with a button that
   * opens the screen so the user can take over, then hand back.
   */
  "needs_help",
  /**
   * The pea is at a sign-in form. `text` says what it needs and `login` which
   * boxes. Shown as a card with a private form; see `logins.ts`.
   */
  "needs_login",
  /**
   * The pea wants a yes first. `text` says for what and `approval` the rest.
   * Shown as a card with buttons; see `approvals.ts`.
   */
  "needs_approval",
  "error",
  "info",
] as const

export const messageSchema = z.object({
  id: z.string(),
  peaId: z.string(),
  role: z.enum(MESSAGE_ROLES),
  text: z.string(),
  attachments: z.array(attachmentSchema),
  reactions: z.array(reactionSchema),
  status: z.enum(MESSAGE_STATUSES),
  /** Only on role "system". */
  noteKind: z.enum(SYSTEM_NOTE_KINDS).nullable(),
  /** The turn that produced it (pea messages) or that it started (user). */
  turnId: z.string().nullable(),
  /** Only on "needs_help": when the user handed the screen back. */
  helpDoneAt: z.number().nullable(),
  /** Only on "needs_login". Never holds what was typed in. */
  login: loginRequestSchema.nullable(),
  /** Only on "needs_approval". */
  approval: approvalSchema.nullable(),
  /**
   * Things to choose from, shown as numbered cards to swipe through. Their
   * pictures are in `attachments` too: don't show those again.
   */
  finds: z.array(findSchema).nullable(),
  createdAt: z.number(),
})
export type Message = z.infer<typeof messageSchema>

/** Which family a tool call belongs to: picks the icon and verb in the UI. */
export const ACTIVITY_KINDS = [
  "computer",
  "browser",
  "web_search",
  "web_fetch",
  "memory",
  "routine",
  "pea",
  "usage",
  "other",
] as const
export const ACTIVITY_STATUSES = ["running", "ok", "error"] as const

/** One tool call a pea made during a turn. Shown as a quiet pill, expandable. */
export const activitySchema = z.object({
  id: z.string(),
  peaId: z.string(),
  turnId: z.string(),
  kind: z.enum(ACTIVITY_KINDS),
  /** Raw tool name, e.g. "computer_exec". */
  tool: z.string(),
  /** Human summary, e.g. "ran `ls -la`" or "searched the web for pea facts". */
  title: z.string(),
  /** Tool input as JSON, for the detail sheet. */
  input: z.unknown(),
  /** Trimmed tool output for the detail sheet. Null while running. */
  outputPreview: z.string().nullable(),
  /** A screenshot that goes with it (what the screen looked like after). */
  imageUrl: z.string().nullable(),
  status: z.enum(ACTIVITY_STATUSES),
  startedAt: z.number(),
  endedAt: z.number().nullable(),
})
export type Activity = z.infer<typeof activitySchema>

/**
 * One pea asking another. Both threads get an activity with this tool name:
 * the asker's has `{ pea, message }` as input, the other's `{ from, message }`.
 * In both, `outputPreview` is the answer, or what went wrong on "error".
 */
export const PEA_MESSAGE_TOOL = "pea_message"

const askedInputSchema = z.object({ pea: z.string(), message: z.string() })
const answeredInputSchema = z.object({ from: z.string(), message: z.string() })

export interface PeaExchange {
  /** The name of the other pea. */
  with: string
  /** Whether the pea whose thread this is did the asking. */
  isAsker: boolean
  message: string
}

/** What was said in a pea-to-pea activity, or null for any other. */
export function peaExchange({
  tool,
  input,
}: Pick<Activity, "tool" | "input">): PeaExchange | null {
  if (tool !== PEA_MESSAGE_TOOL) {
    return null
  }
  const asked = askedInputSchema.safeParse(input)
  if (asked.success) {
    const { pea, message } = asked.data
    return { with: pea, isAsker: true, message }
  }
  const answered = answeredInputSchema.safeParse(input)
  if (answered.success) {
    const { from, message } = answered.data
    return { with: from, isAsker: false, message }
  }
  return null
}

/**
 * A thread is one ordered list of messages and activities. `seq` is a
 * server-wide increasing integer: sort by it, and page backwards with it.
 */
export const threadItemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("message"),
    seq: z.number(),
    message: messageSchema,
  }),
  z.object({
    type: z.literal("activity"),
    seq: z.number(),
    activity: activitySchema,
  }),
])
export type ThreadItem = z.infer<typeof threadItemSchema>

export const THREAD_PAGE_DEFAULT = 60
export const THREAD_PAGE_MAX = 200

export const threadPageSchema = z.object({
  /** Ascending by seq. */
  items: z.array(threadItemSchema),
  /** Pass as `before` to load older items. Null when the start is reached. */
  nextBefore: z.number().nullable(),
})
export type ThreadPage = z.infer<typeof threadPageSchema>

export const MESSAGE_TEXT_MAX = 20000

export const sendMessageInputSchema = z.object({
  text: z.string().max(MESSAGE_TEXT_MAX),
  attachmentIds: z.array(z.string()).max(8).optional(),
})
export type SendMessageInput = z.infer<typeof sendMessageInputSchema>

export const sendMessageResultSchema = z.object({
  item: threadItemSchema,
  turnId: z.string(),
})
export type SendMessageResult = z.infer<typeof sendMessageResultSchema>

/** emoji null removes the user's tapback. */
export const setReactionInputSchema = z.object({
  emoji: tapbackSchema.nullable(),
})
export type SetReactionInput = z.infer<typeof setReactionInputSchema>

export const searchHitSchema = z.object({
  peaId: z.string(),
  seq: z.number(),
  messageId: z.string(),
  role: z.enum(MESSAGE_ROLES),
  /** Matched text with the hit wrapped in <mark>…</mark>. */
  snippet: z.string(),
  createdAt: z.number(),
})
export type SearchHit = z.infer<typeof searchHitSchema>
