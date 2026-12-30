import { cn } from "cn"
import type { ReactNode } from "react"

import { useMediaQuery, WIDE_QUERY } from "@/hooks/use-media-query"

interface SplitViewProps {
  list: ReactNode
  detail: ReactNode
  /** Pinned to the right of the detail pane. Only for big windows. */
  aside?: ReactNode
  /** On a phone, the detail pane covers the list once something is open. */
  isDetailOpen: boolean
}

/**
 * One pane at a time on a phone, two side by side from 900px. The list stays
 * mounted underneath, so going back finds it exactly where it was.
 */
export function SplitView({
  list,
  detail,
  aside,
  isDetailOpen,
}: SplitViewProps) {
  const isWide = useMediaQuery(WIDE_QUERY)
  return (
    <div className="fixed inset-x-0 top-0 flex h-(--app-height) overflow-hidden">
      <div
        inert={!isWide && isDetailOpen}
        className="isolate h-full w-full wide:w-88 wide:shrink-0 wide:border-r"
      >
        {list}
      </div>
      <main
        className={cn(
          "isolate h-full min-w-0 bg-background wide:relative wide:flex-1",
          "max-[899px]:absolute max-[899px]:inset-0",
          isDetailOpen
            ? "max-[899px]:animate-in max-[899px]:duration-300 max-[899px]:ease-out max-[899px]:slide-in-from-right-full"
            : "max-[899px]:hidden",
        )}
      >
        {detail}
      </main>
      {aside}
    </div>
  )
}
