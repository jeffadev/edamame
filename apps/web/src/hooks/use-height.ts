import { useLayoutEffect, useRef, useState } from "react"

/** The live height of an element, for making room behind floating bars. */
export function useHeight<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null)
  const [height, setHeight] = useState(initial)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const measure = () => {
      setHeight(element.offsetHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    // The safe area can change just the padding when the keyboard opens.
    observer.observe(element, { box: "border-box" })
    return () => {
      observer.disconnect()
    }
  }, [])
  return [ref, height] as const
}
