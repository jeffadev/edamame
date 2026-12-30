import type { ServerEvent } from "@edamame/shared/events"
import type { Routine } from "@edamame/shared/routines"
import type { Bootstrap } from "@edamame/shared/settings"

import type { LiveState, ThreadState } from "./state"
import { appendDelta, putItem } from "./thread-merge"

function updateThread(
  state: LiveState,
  peaId: string,
  update: (thread: ThreadState) => ThreadState,
): LiveState {
  const thread = state.threads[peaId]
  // Never opened here: the first page will include whatever this was.
  if (!thread) {
    return state
  }
  return { ...state, threads: { ...state.threads, [peaId]: update(thread) } }
}

export function putRoutine(list: Routine[], routine: Routine) {
  const index = list.findIndex((item) => item.id === routine.id)
  return index === -1 ? [...list, routine] : list.with(index, routine)
}

export function removePea(state: LiveState, peaId: string): LiveState {
  const { [peaId]: _pea, ...peas } = state.peas
  const { [peaId]: _thread, ...threads } = state.threads
  const { [peaId]: _routines, ...routines } = state.routines
  return { ...state, peas, threads, routines }
}

export function applyBootstrap(
  state: LiveState,
  bootstrap: Bootstrap,
): LiveState {
  return {
    ...state,
    settings: bootstrap.settings,
    models: bootstrap.models,
    clis: bootstrap.clis,
    serverVersion: bootstrap.serverVersion,
    computer: bootstrap.computer,
    update: bootstrap.update ?? null,
    peas: Object.fromEntries(bootstrap.peas.map((pea) => [pea.id, pea])),
  }
}

/** The whole live state, moved forward by one server event. Pure. */
export function applyEvent(state: LiveState, event: ServerEvent): LiveState {
  switch (event.type) {
    case "pea.created":
    case "pea.updated":
      return { ...state, peas: { ...state.peas, [event.pea.id]: event.pea } }
    case "pea.deleted":
      return removePea(state, event.peaId)
    case "thread.item":
    case "thread.item.updated":
      return updateThread(state, event.peaId, (thread) =>
        putItem(thread, event.item),
      )
    case "message.delta":
      return updateThread(state, event.peaId, (thread) =>
        appendDelta(thread, event.messageId, event.delta),
      )
    case "routine.updated": {
      const { peaId } = event.routine
      const list = state.routines[peaId]
      return list
        ? {
            ...state,
            routines: {
              ...state.routines,
              [peaId]: putRoutine(list, event.routine),
            },
          }
        : state
    }
    case "routine.deleted": {
      const list = state.routines[event.peaId]
      return list
        ? {
            ...state,
            routines: {
              ...state.routines,
              [event.peaId]: list.filter((item) => item.id !== event.routineId),
            },
          }
        : state
    }
    case "computer.status":
      return { ...state, computer: event.computer }
    case "update.status":
      return { ...state, update: event.update }
    // Not state: the sync layer refetches (or ignores) these.
    case "hello":
    case "computer.command":
    case "memory.changed":
    case "usage.changed":
      return state
  }
}
