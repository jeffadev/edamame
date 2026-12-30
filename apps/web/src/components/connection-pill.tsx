import { useEffect, useState } from "react"

import { useLive } from "@/lib/live/store"

/** Short blips fix themselves: only mention the ones that last. */
const PATIENCE_MS = 3000

export function ConnectionPill() {
  const connected = useLive((state) => state.connected)
  return connected ? null : <PatientPill />
}

function PatientPill() {
  const [isVisible, setIsVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(true)
    }, PATIENCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [])
  if (!isVisible) {
    return null
  }
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+0.5rem)] z-60 flex justify-center"
    >
      <span className="rounded-full bg-secondary px-4 py-2 text-[13px] shadow-lg">
        Lost the connection. Trying again…
      </span>
    </div>
  )
}
