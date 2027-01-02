import type { ServerEvent } from "@edamame/shared/events"

import { isUnauthorized } from "@/lib/api/api-error"
import { api } from "@/lib/api/client"
import { checkForUpdate, takeNextUpdate } from "@/lib/app-update"
import { queryClient } from "@/lib/query-client"
import { QUERY_KEYS } from "@/lib/query-keys"

import { applyBootstrap } from "./apply-event"
import { dispatchEvent, useLive } from "./store"
import { mergeLatestPage } from "./thread-merge"

/** Load anyway if the event stream is slow to open. */
const STREAM_GRACE_MS = 2500

let unsubscribe: (() => void) | null = null
/** Pea, computer and update events seen while a bootstrap is in flight: they're newer. */
let sinceBootstrap: ServerEvent[] | null = null
/** An update was started from this tab, so the restart to come is no surprise. */
let isUpdateOurs = false

/**
 * True before asking for the update, as the server may be gone before it
 * answers. False again if it says no.
 */
export function expectRestart(isExpected: boolean) {
  isUpdateOurs = isExpected
}

function handleEvent(event: ServerEvent) {
  dispatchEvent(event)
  if (event.type === "memory.changed") {
    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.memory(event.peaId),
    })
  }
  if (event.type === "usage.changed") {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage })
    // The context meter on the contact card moves with every request.
    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.memory(event.peaId),
    })
  }
  if (event.type === "update.status" && event.update.state !== "installing") {
    isUpdateOurs = false
  }
  if (
    event.type.startsWith("pea.") ||
    event.type === "computer.status" ||
    event.type === "update.status"
  ) {
    sinceBootstrap?.push(event)
  }
}

/** Refetch the newest page of a thread and fold it in. */
export async function loadLatest(peaId: string) {
  const page = await api().thread(peaId)
  useLive.setState((state) => {
    const thread = state.threads[peaId]
    if (!thread) {
      return {}
    }
    const threads = { ...state.threads, [peaId]: mergeLatestPage(thread, page) }
    const entries = state.outbox[peaId]
    if (thread.loaded || !entries?.length) {
      return { threads }
    }
    // A text sent before history arrived follows that history, but precedes
    // anything that came in live while we were waiting.
    const firstLive = thread.items[0]?.seq ?? Infinity
    const afterSeq =
      page.items.findLast((item) => item.seq < firstLive)?.seq ?? 0
    const placed = entries.map((entry) =>
      entry.afterSeq === null ? { ...entry, afterSeq } : entry,
    )
    return { threads, outbox: { ...state.outbox, [peaId]: placed } }
  })
}

let openPeaId: string | null = null

/** Which thread is on screen: it's the one refetched after a reconnect. */
export function setOpenPea(peaId: string | null) {
  openPeaId = peaId
}

function refreshSideData() {
  void queryClient.invalidateQueries()
  const { routines } = useLive.getState()
  for (const peaId of Object.keys(routines)) {
    void api()
      .routines(peaId)
      .then((list) => {
        useLive.setState((state) => ({
          routines: { ...state.routines, [peaId]: list },
        }))
      }, ignoreForNow)
  }
}

/** A failed background refresh keeps the old data; the next open retries. */
function ignoreForNow(error: unknown) {
  console.warn("Background refresh failed", error)
}

async function resync() {
  const isFirst = useLive.getState().phase !== "ready"
  sinceBootstrap = []
  try {
    const bootstrap = await api().bootstrap()
    const newer = sinceBootstrap
    if (bootstrap.update?.state !== "installing") {
      isUpdateOurs = false
    }
    useLive.setState((state) => ({
      ...applyBootstrap(state, bootstrap),
      phase: "ready",
      connected: true,
      // Threads that aren't on screen may have gaps now: reload when opened.
      threads: Object.fromEntries(
        Object.entries(state.threads).filter(([peaId]) => peaId === openPeaId),
      ),
    }))
    newer.forEach(dispatchEvent)
    if (!isFirst) {
      refreshSideData()
      if (openPeaId !== null) {
        await loadLatest(openPeaId)
      }
    }
  } catch (error) {
    if (isUnauthorized(error)) {
      signedOut()
    } else if (isFirst) {
      useLive.setState({ phase: "unreachable" })
    } else {
      ignoreForNow(error)
    }
  } finally {
    sinceBootstrap = null
  }
}

function signedOut() {
  unsubscribe?.()
  unsubscribe = null
  queryClient.clear()
  useLive.setState({
    phase: "login",
    threads: {},
    routines: {},
    outbox: {},
  })
}

function openStream() {
  unsubscribe?.()
  let hasOpened = false
  unsubscribe = api().subscribe({
    onEvent: handleEvent,
    onOpen: () => {
      if (hasOpened) {
        // Back after a gap: the server may have been replaced by a newer one.
        if (isUpdateOurs) {
          takeNextUpdate()
        } else {
          checkForUpdate()
        }
      }
      hasOpened = true
      void resync()
    },
    onDown: () => {
      useLive.setState({ connected: false })
      // Down because the session ended? Asking finds out.
      if (hasOpened) {
        void checkSession()
      }
    },
  })
  setTimeout(() => {
    if (!hasOpened && useLive.getState().phase !== "ready") {
      void resync()
    }
  }, STREAM_GRACE_MS)
}

async function checkSession() {
  try {
    const auth = await api().authState()
    if (auth.required && !auth.authenticated) {
      signedOut()
    }
  } catch {
    // Offline or restarting: the stream keeps retrying.
  }
}

/**
 * Runs at start and from the "try again" button. Quietly, it changes nothing
 * on screen unless the server answers: for retrying while it is away.
 */
export async function start({ quietly = false } = {}) {
  if (!quietly) {
    useLive.setState({ phase: "loading" })
  }
  try {
    const auth = await api().authState()
    useLive.setState({ authRequired: auth.required })
    if (auth.required && !auth.authenticated) {
      useLive.setState({ phase: "login" })
      return
    }
    useLive.setState({ phase: "loading" })
    openStream()
  } catch {
    useLive.setState({ phase: "unreachable" })
  }
}

export async function signIn(passcode: string) {
  const auth = await api().login({ passcode })
  if (!auth.authenticated) {
    return false
  }
  useLive.setState({ phase: "loading" })
  openStream()
  return true
}

export async function signOut() {
  await api().logout()
  signedOut()
}
