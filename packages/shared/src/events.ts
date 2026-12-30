import { z } from "zod"

import { peaSchema } from "./peas.ts"
import { computerCommandSchema, computerStatusSchema } from "./computer.ts"
import { routineSchema } from "./routines.ts"
import { threadItemSchema } from "./thread.ts"
import { updateStatusSchema } from "./updates.ts"

/**
 * Everything the server pushes over the single SSE stream (GET /api/events).
 * Each SSE message is one JSON-encoded ServerEvent in the `data:` field.
 * There is no replay: after a reconnect the client refetches bootstrap and
 * the open thread.
 */
export const serverEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), serverTime: z.number() }),

  z.object({ type: z.literal("pea.created"), pea: peaSchema }),
  /** Also sent for status, unread and lastMessage changes. */
  z.object({ type: z.literal("pea.updated"), pea: peaSchema }),
  z.object({ type: z.literal("pea.deleted"), peaId: z.string() }),

  /** A new message or activity in a thread. */
  z.object({
    type: z.literal("thread.item"),
    peaId: z.string(),
    item: threadItemSchema,
  }),
  /** An existing item changed: message finished, activity ended, tapback set. */
  z.object({
    type: z.literal("thread.item.updated"),
    peaId: z.string(),
    item: threadItemSchema,
  }),
  /** Text to append to a message whose status is "streaming". */
  z.object({
    type: z.literal("message.delta"),
    peaId: z.string(),
    messageId: z.string(),
    delta: z.string(),
  }),

  z.object({ type: z.literal("routine.updated"), routine: routineSchema }),
  z.object({
    type: z.literal("routine.deleted"),
    routineId: z.string(),
    peaId: z.string(),
  }),

  /** Hints to refetch: the payloads are too big to push. */
  z.object({ type: z.literal("memory.changed"), peaId: z.string() }),
  z.object({ type: z.literal("usage.changed"), peaId: z.string() }),

  z.object({
    type: z.literal("computer.status"),
    computer: computerStatusSchema,
  }),
  /** Sent when a command starts and again when it ends (same id). */
  z.object({
    type: z.literal("computer.command"),
    command: computerCommandSchema,
  }),

  /** A newer release was found, is being installed, or did not go in. */
  z.object({ type: z.literal("update.status"), update: updateStatusSchema }),
])
export type ServerEvent = z.infer<typeof serverEventSchema>

export const SSE_HEARTBEAT_MS = 15000
