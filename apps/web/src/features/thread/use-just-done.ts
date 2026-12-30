import { useState } from "react"

/** True once `isDone` has turned true while on screen. */
export function useJustDone(isDone: boolean) {
  const [wasDone] = useState(isDone)
  return isDone && !wasDone
}
