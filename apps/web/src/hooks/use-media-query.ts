import { useSyncExternalStore } from "react"

/** Matches the `wide:` variant in index.css. */
export const WIDE_QUERY = "(min-width: 900px)"

/** Room for the list, a conversation and the screen beside each other. */
export const ROOMY_QUERY = "(min-width: 1100px)"

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", onChange)
      return () => {
        list.removeEventListener("change", onChange)
      }
    },
    () => window.matchMedia(query).matches,
  )
}
