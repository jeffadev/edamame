import { useLayoutEffect, useRef } from "react"

/** Grows a textarea with its text. CSS field-sizing isn't on older iPhones. */
export function useAutoGrow(text: string) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (element) {
      element.style.height = "auto"
      element.style.height = `${String(element.scrollHeight)}px`
    }
  }, [text])
  return ref
}
