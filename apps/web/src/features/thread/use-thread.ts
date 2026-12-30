import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { api } from "@/lib/api/client"
import { loadOlder, openThread, putPea } from "@/lib/live/actions"
import { EMPTY_THREAD } from "@/lib/live/state"
import { useLive } from "@/lib/live/store"
import { setOpenPea } from "@/lib/live/sync"

import { buildThreadRows } from "./thread-rows"

/**
 * Loads a thread, keeps it live, and pages back through it. Mount it with
 * key={peaId}, so one pea's error never shows on another.
 */
export function useThread(peaId: string) {
  const thread = useLive((state) => state.threads[peaId]) ?? EMPTY_THREAD
  const outbox = useLive((state) => state.outbox[peaId])
  const [error, setError] = useState<unknown>(null)
  const isLoadingOlder = useRef(false)

  useEffect(() => {
    setOpenPea(peaId)
    openThread(peaId).catch(setError)
    return () => {
      setOpenPea(null)
    }
  }, [peaId])

  const retry = useCallback(() => {
    setError(null)
    openThread(peaId).catch(setError)
  }, [peaId])

  const loadMore = useCallback(() => {
    if (isLoadingOlder.current) {
      return
    }
    isLoadingOlder.current = true
    loadOlder(peaId)
      .catch((caught: unknown) => {
        console.warn("Couldn't load older messages", caught)
      })
      .finally(() => {
        isLoadingOlder.current = false
      })
  }, [peaId])

  const rows = useMemo(
    () => buildThreadRows(thread.items, outbox, peaId),
    [thread.items, outbox, peaId],
  )
  return { thread, rows, error, retry, loadMore }
}

/** Reading a thread clears its unread dot, but only if someone's looking. */
export function useMarkRead(peaId: string, unreadCount: number) {
  useEffect(() => {
    if (unreadCount === 0) {
      return
    }
    const markRead = () => {
      if (document.visibilityState === "visible") {
        api()
          .markRead(peaId)
          .then(putPea, (caught: unknown) => {
            console.warn("Couldn't mark as read", caught)
          })
      }
    }
    markRead()
    document.addEventListener("visibilitychange", markRead)
    return () => {
      document.removeEventListener("visibilitychange", markRead)
    }
  }, [peaId, unreadCount])
}
