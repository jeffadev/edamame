import type { ComputerStatus } from "@edamame/shared/computer"
import type { Pea } from "@edamame/shared/peas"
import type { Routine } from "@edamame/shared/routines"
import type { Settings } from "@edamame/shared/settings"
import { THREAD_PAGE_DEFAULT, type ThreadItem } from "@edamame/shared/thread"
import type { UpdateStatus } from "@edamame/shared/updates"

import { api } from "@/lib/api/client"

import { removePea } from "./apply-event"
import { type OutboxEntry, settleOutbox } from "./outbox"
import { EMPTY_THREAD, type ThreadState } from "./state"
import { dispatchEvent, type Draft, useLive } from "./store"
import { loadLatest } from "./sync"
import { mergeOlderPage, putItem } from "./thread-merge"

/** Mutations answer with the new pea: use it without waiting for the event. */
export function putPea(pea: Pea) {
  useLive.setState((state) => ({ peas: { ...state.peas, [pea.id]: pea } }))
}

export function dropPea(peaId: string) {
  useLive.setState((state) => removePea(state, peaId))
}

function setThread(
  peaId: string,
  update: (thread: ThreadState) => ThreadState,
) {
  useLive.setState((state) => ({
    threads: {
      ...state.threads,
      [peaId]: update(state.threads[peaId] ?? EMPTY_THREAD),
    },
  }))
}

/** Start collecting live items for a thread, then fetch its newest page. */
export async function openThread(peaId: string) {
  setThread(peaId, (thread) => thread)
  if (!useLive.getState().threads[peaId]?.loaded) {
    await loadLatest(peaId)
  }
}

export async function loadOlder(peaId: string, limit = THREAD_PAGE_DEFAULT) {
  const before = useLive.getState().threads[peaId]?.nextBefore
  if (before === null || before === undefined) {
    return
  }
  const page = await api().thread(peaId, { before, limit })
  setThread(peaId, (thread) => mergeOlderPage(thread, page))
}

export function putThreadItem(peaId: string, item: ThreadItem) {
  setThread(peaId, (thread) => putItem(thread, item))
}

function setOutbox(
  peaId: string,
  update: (entries: OutboxEntry[]) => OutboxEntry[],
) {
  useLive.setState((state) => ({
    outbox: { ...state.outbox, [peaId]: update(state.outbox[peaId] ?? []) },
  }))
}

let nextLocalId = 0

export async function sendMessage(peaId: string, draft: Draft) {
  nextLocalId += 1
  const thread = useLive.getState().threads[peaId]
  const entry: OutboxEntry = {
    localId: nextLocalId,
    afterSeq: thread?.items.at(-1)?.seq ?? (thread?.loaded ? 0 : null),
    text: draft.text.trim(),
    attachments: draft.attachments,
    createdAt: Date.now(),
    status: "sending",
  }
  setOutbox(peaId, (entries) => [...entries, entry])
  await deliver(peaId, entry)
}

export async function retryMessage(peaId: string, entry: OutboxEntry) {
  setOutbox(peaId, (entries) =>
    entries.map((other) =>
      other.localId === entry.localId
        ? { ...other, status: "sending", retryAfterId: nextLocalId }
        : other,
    ),
  )
  await deliver(peaId, entry)
}

async function deliver(peaId: string, entry: OutboxEntry) {
  try {
    const result = await api().sendMessage(peaId, {
      text: entry.text,
      attachmentIds: entry.attachments.map((attachment) => attachment.id),
    })
    putThreadItem(peaId, result.item)
    setOutbox(peaId, (entries) =>
      settleOutbox(entries, result.item, entry.localId),
    )
  } catch (error) {
    console.warn("Message not sent", error)
    setOutbox(peaId, (entries) =>
      entries.map((other) =>
        other.localId === entry.localId
          ? { ...other, status: "failed" }
          : other,
      ),
    )
  }
}

const EMPTY_DRAFT: Draft = { text: "", attachments: [] }

export function updateDraft(peaId: string, update: (draft: Draft) => Draft) {
  useLive.setState((state) => ({
    drafts: {
      ...state.drafts,
      [peaId]: update(state.drafts[peaId] ?? EMPTY_DRAFT),
    },
  }))
}

/** After this, the event stream keeps a pea's routines up to date. */
export async function loadRoutines(peaId: string) {
  const list = await api().routines(peaId)
  useLive.setState((state) => ({
    routines: { ...state.routines, [peaId]: list },
  }))
}

export function putRoutineItem(routine: Routine) {
  dispatchEvent({ type: "routine.updated", routine })
}

export function dropRoutine({ id, peaId }: Routine) {
  dispatchEvent({ type: "routine.deleted", routineId: id, peaId })
}

export function putComputer(computer: ComputerStatus) {
  useLive.setState({ computer })
}

export function putUpdate(update: UpdateStatus) {
  useLive.setState({ update })
}

export function putSettings(settings: Settings) {
  useLive.setState({ settings })
}
