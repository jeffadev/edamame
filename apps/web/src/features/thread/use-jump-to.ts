import { THREAD_PAGE_MAX } from "@edamame/shared/thread"
import { type RefObject, useEffect, useState } from "react"

import { loadOlder } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"

/** Give up beyond this many pages: about 4,000 messages back. */
const MAX_PAGES = 20

interface JumpOptions {
  peaId: string
  /** The seq to land on, from a search result. */
  at: number | undefined
  isLoaded: boolean
  scrollerRef: RefObject<HTMLDivElement | null>
  unpin: () => void
}

async function loadBackTo(peaId: string, seq: number) {
  for (let page = 0; page < MAX_PAGES; page++) {
    const thread = useLive.getState().threads[peaId]
    const oldest = thread?.items[0]?.seq
    if (!thread || thread.nextBefore === null || (oldest ?? 0) <= seq) {
      return
    }
    await loadOlder(peaId, THREAD_PAGE_MAX)
  }
}

/** Scrolls to one message, loading back to it first. Returns it to highlight. */
export function useJumpTo({
  peaId,
  at,
  isLoaded,
  scrollerRef,
  unpin,
}: JumpOptions) {
  const [landedOn, setLandedOn] = useState<number | null>(null)
  useEffect(() => {
    if (at === undefined || !isLoaded) {
      return
    }
    let isCurrent = true
    unpin()
    loadBackTo(peaId, at)
      .then(() => {
        requestAnimationFrame(() => {
          if (isCurrent) {
            unpin()
            scrollerRef.current
              ?.querySelector(`[data-seq="${String(at)}"]`)
              ?.scrollIntoView({ block: "center" })
            setLandedOn(at)
          }
        })
      })
      .catch((error: unknown) => {
        console.warn("Couldn't jump to that message", error)
      })
    return () => {
      isCurrent = false
    }
  }, [peaId, at, isLoaded, scrollerRef, unpin])
  return landedOn
}
