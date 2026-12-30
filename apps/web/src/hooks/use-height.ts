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
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])
  return [ref, height] as const
}
