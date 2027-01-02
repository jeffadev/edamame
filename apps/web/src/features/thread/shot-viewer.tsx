import { ChevronLeft, ChevronRight, X } from "lucide-react"
import type { KeyboardEvent, ReactNode } from "react"

import { IconButton } from "@/components/icon-button"
import { TopDialog } from "@/components/top-dialog"

import { ActivityTitle } from "./activity-line"
import type { Shot } from "./activity-steps"
import { ZoomableImage } from "./zoomable-image"

interface ShotViewerProps {
  shots: Shot[]
  shotId: string
  onView: (shotId: string) => void
  onClose: () => void
  /** What it is a picture of. */
  label?: string
  /** Instead of the title, under the picture. */
  caption?: ReactNode
}

/** Pictures at full size, above whatever they were opened from. */
export function ShotViewer({
  shots,
  shotId,
  onView,
  onClose,
  label = "Screenshot",
  caption,
}: ShotViewerProps) {
  const index = shots.findIndex((shot) => shot.id === shotId)
  const shot = shots[index]
  if (!shot) {
    return null
  }

  function go(step: number) {
    const next = shots[index + step]
    if (next) {
      onView(next.id)
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowLeft") {
      go(-1)
    } else if (event.key === "ArrowRight") {
      go(1)
    }
  }

  return (
    <TopDialog label={label} onClose={onClose} onKeyDown={onKeyDown}>
      <header className="flex items-center justify-between px-2 pt-[calc(var(--safe-top)+0.5rem)] pb-2">
        <span className="px-3 text-[15px] text-muted-foreground tabular-nums">
          {index + 1} of {shots.length}
        </span>
        <IconButton label="Close" onClick={onClose}>
          <X className="size-6" />
        </IconButton>
      </header>
      <ZoomableImage
        key={shot.id}
        src={shot.url}
        alt={shot.title.replaceAll("`", "")}
      />
      <footer className="flex items-center gap-2 px-2 pt-2 pb-[calc(var(--safe-bottom)+0.75rem)]">
        <IconButton
          label="Previous"
          hintSide="top"
          disabled={index === 0}
          onClick={() => {
            go(-1)
          }}
        >
          <ChevronLeft className="size-6" />
        </IconButton>
        {caption ?? (
          <p className="min-w-0 flex-1 text-center text-[15px] wrap-break-word first-letter:uppercase">
            <ActivityTitle title={shot.title} />
          </p>
        )}
        <IconButton
          label="Next"
          hintSide="top"
          disabled={index === shots.length - 1}
          onClick={() => {
            go(1)
          }}
        >
          <ChevronRight className="size-6" />
        </IconButton>
      </footer>
    </TopDialog>
  )
}
