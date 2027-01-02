import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

/** Closer to the end than this counts as "at the bottom". */
const PINNED_DISTANCE = 60
const JUMP_BUTTON_DISTANCE = 500
/** Start loading older messages this far before the top. */
const LOAD_AHEAD = 700

interface PinnedScrollOptions {
  /** Changes when older items are added in front. */
  firstSeq: number | undefined
  /** Anything that changes when the content does. */
  content: unknown
  onNearTop: () => void
}

/** A card's own field must stay in sight when the phone keyboard opens. */
function showFocusedField(content: HTMLElement) {
  const field = document.activeElement
  if (field instanceof HTMLInputElement && content.contains(field)) {
    field.scrollIntoView({ block: "nearest" })
  }
}

/**
 * Chat scrolling: opens at the end, follows new text while you're there, stays
 * put when you've scrolled up, and doesn't jump when older messages load.
 */
export function usePinnedScroll({
  firstSeq,
  content,
  onNearTop,
}: PinnedScrollOptions) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const isPinned = useRef(true)
  const before = useRef({ height: 0, firstSeq })
  const lastTop = useRef(0)
  const [isFarUp, setIsFarUp] = useState(false)

  const scrollToEnd = useCallback((behavior: ScrollBehavior = "instant") => {
    isPinned.current = true
    const scroller = scrollerRef.current
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior })
  }, [])

  const unpin = useCallback(() => {
    isPinned.current = false
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return
    }
    const wasPrepended = before.current.firstSeq !== firstSeq
    if (isPinned.current) {
      scroller.scrollTop = scroller.scrollHeight
    } else if (wasPrepended) {
      scroller.scrollTop += scroller.scrollHeight - before.current.height
    }
    before.current = { height: scroller.scrollHeight, firstSeq }
  }, [firstSeq, content])

  // Images loading, the keyboard opening, the window resizing.
  useEffect(() => {
    const scroller = scrollerRef.current
    const inner = contentRef.current
    if (!scroller || !inner) {
      return
    }
    const observer = new ResizeObserver((entries) => {
      if (isPinned.current) {
        scroller.scrollTop = scroller.scrollHeight
        // The scroll event can arrive after another resize.
        lastTop.current = scroller.scrollTop
      }
      if (entries.some((entry) => entry.target === scroller)) {
        showFocusedField(inner)
      }
      before.current.height = scroller.scrollHeight
    })
    observer.observe(scroller)
    // A taller composer adds padding below the messages.
    observer.observe(inner, { box: "border-box" })
    return () => {
      observer.disconnect()
    }
  }, [])

  const onScroll = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return
    }
    const { scrollHeight, scrollTop, clientHeight } = scroller
    const distance = scrollHeight - scrollTop - clientHeight
    // Turning the phone can shorten the thread and push scrollTop back before
    // the resize observer runs. Only scrolling up leaves the end.
    if (distance < PINNED_DISTANCE) {
      isPinned.current = true
    } else if (
      scrollTop < lastTop.current &&
      scrollHeight >= before.current.height
    ) {
      isPinned.current = false
    }
    lastTop.current = scrollTop
    setIsFarUp(distance > JUMP_BUTTON_DISTANCE)
    if (scrollTop < LOAD_AHEAD) {
      onNearTop()
    }
  }, [onNearTop])

  // A page of nothing but tool calls folds into one line and leaves nothing to
  // scroll, so the scroll handler alone would never load more.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (scroller && scroller.scrollHeight <= scroller.clientHeight) {
      onNearTop()
    }
  }, [content, onNearTop])

  return { scrollerRef, contentRef, onScroll, scrollToEnd, unpin, isFarUp }
}
