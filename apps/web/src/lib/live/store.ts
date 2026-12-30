import type { ServerEvent } from "@edamame/shared/events"
import type { Attachment, ThreadItem } from "@edamame/shared/thread"
import { create } from "zustand"

import { applyEvent } from "./apply-event"
import { loadDrafts, saveDrafts } from "./draft-storage"
import { type OutboxEntry, settleOutbox } from "./outbox"
import { INITIAL_LIVE_STATE, type LiveState } from "./state"

export type Phase = "loading" | "login" | "ready" | "unreachable"

export interface Draft {
  text: string
  attachments: Attachment[]
}

export interface LiveStore extends LiveState {
  phase: Phase
  /** False while the event stream is down. */
  connected: boolean
  authRequired: boolean
  outbox: Record<string, OutboxEntry[]>
  drafts: Record<string, Draft>
}

/**
 * Everything the server pushes, plus what's typed but not sent. Changes go
 * through applyEvent or the actions in actions.ts.
 */
export const useLive = create<LiveStore>()(() => ({
  ...INITIAL_LIVE_STATE,
  phase: "loading",
  connected: true,
  authRequired: true,
  outbox: {},
  drafts: loadDrafts(),
}))

useLive.subscribe((state, previous) => {
  if (state.drafts !== previous.drafts) {
    saveDrafts(state.drafts)
  }
})

function settle(outbox: LiveStore["outbox"], peaId: string, item: ThreadItem) {
  const entries = outbox[peaId]
  return entries ? { ...outbox, [peaId]: settleOutbox(entries, item) } : outbox
}

export function dispatchEvent(event: ServerEvent) {
  useLive.setState((state) => ({
    ...applyEvent(state, event),
    outbox:
      event.type === "thread.item"
        ? settle(state.outbox, event.peaId, event.item)
        : state.outbox,
  }))
}
