import { useCallback, useLayoutEffect, useRef, useState } from "react"

/** Browsers stop a fraction of a pixel short of the end. */
const SLACK = 2

/** Steps through a row that scrolls sideways, one item at a time. */
export function useSideScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  /** Where a step is heading, so that quick clicks add up. */
  const target = useRef<number | null>(null)
  const [hasPrevious, setHasPrevious] = useState(false)
  const [hasNext, setHasNext] = useState(false)

  const measure = useCallback(() => {
    const row = ref.current
    if (!row) {
      return
    }
    const end = row.scrollWidth - row.clientWidth
    setHasPrevious(row.scrollLeft > SLACK)
    setHasNext(row.scrollLeft < end - SLACK)
    if (
      target.current !== null &&
      Math.abs(row.scrollLeft - target.current) <= SLACK
    ) {
      target.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const row = ref.current
    if (!row) {
      return
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => {
      observer.disconnect()
    }
  }, [measure])

  /** The user took over: forget where the last step was going. */
  const letGo = useCallback(() => {
    target.current = null
  }, [])

  const step = useCallback((direction: -1 | 1) => {
    const row = ref.current
    const [first, second] = row?.children ?? []
    if (!row || !first || !second) {
      return
    }
    const size =
      second.getBoundingClientRect().left - first.getBoundingClientRect().left
    const end = row.scrollWidth - row.clientWidth
    const from = Math.round((target.current ?? row.scrollLeft) / size)
    // From the end, which is rarely a whole number of items, back to the last
    // whole one.
    const isAtEnd = (target.current ?? row.scrollLeft) >= end - SLACK
    const index =
      direction === -1 && isAtEnd ? Math.ceil(end / size) - 1 : from + direction
    target.current = Math.min(Math.max(index * size, 0), end)
    row.scrollTo({ left: target.current })
  }, [])

  return { ref, measure, letGo, step, hasPrevious, hasNext }
}
