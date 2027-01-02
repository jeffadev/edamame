import { useEffect, useRef, useState } from "react"

import { api } from "@/lib/api/client"
import type { ScreenSession } from "@/lib/api/screen-session"
import { useScreenView } from "@/lib/screen-view"

const FIRST_RETRY_MS = 1000
const MAX_RETRY_MS = 10_000

export type Connection = "connecting" | "connected" | "lost"

/** Keeps the live picture going for as long as the computer runs. */
export function useScreenSession(isRunning: boolean) {
  const targetRef = useRef<HTMLDivElement>(null)
  const sessionRef = useRef<ScreenSession | null>(null)
  const [connection, setConnection] = useState<Connection>("connecting")
  const isControlling = useScreenView((state) => state.isControlling)
  const peaId = useScreenView((state) => state.peaId)

  useEffect(() => {
    const target = targetRef.current
    if (!isRunning || !target) {
      return
    }
    let retry: ReturnType<typeof setTimeout> | undefined
    let retryMs = FIRST_RETRY_MS
    let isOver = false

    async function connect(element: HTMLElement) {
      const lost = () => {
        sessionRef.current = null
        setConnection("lost")
        retry = setTimeout(() => void connect(element), retryMs)
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS)
      }
      try {
        const open = await api().loadScreen()
        // The view may have closed while the code for it loaded.
        if (isOver) {
          return
        }
        sessionRef.current = open(element, peaId, {
          onConnect: () => {
            retryMs = FIRST_RETRY_MS
            setConnection("connected")
          },
          onLost: lost,
        })
      } catch (error) {
        console.warn("Couldn’t open the screen", error)
        if (!isOver) {
          lost()
        }
      }
    }

    void connect(target)
    return () => {
      isOver = true
      clearTimeout(retry)
      sessionRef.current?.close()
      sessionRef.current = null
      setConnection("connecting")
    }
  }, [isRunning, peaId])

  useEffect(() => {
    if (connection === "connected") {
      sessionRef.current?.setControl(isControlling)
    }
  }, [connection, isControlling])

  function pressKey(keysym: number) {
    sessionRef.current?.pressKey(keysym)
  }

  function focusScreen() {
    sessionRef.current?.focus()
  }

  return { targetRef, connection, peaId, pressKey, focusScreen }
}
