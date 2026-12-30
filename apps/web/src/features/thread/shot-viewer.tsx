import { cn } from "cn"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useState } from "react"

import { TopDialog } from "@/components/top-dialog"

import { ActivityTitle } from "./activity-line"
import type { Shot } from "./activity-steps"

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
        <ViewerButton label="Close" onClick={onClose}>
          <X className="size-6" />
        </ViewerButton>
      </header>
      <ZoomableShot key={shot.id} shot={shot} />
      <footer className="flex items-center gap-2 px-2 pt-2 pb-[calc(var(--safe-bottom)+0.75rem)]">
        <ViewerButton
          label="Previous"
          disabled={index === 0}
          onClick={() => {
            go(-1)
          }}
        >
          <ChevronLeft className="size-6" />
        </ViewerButton>
        {caption ?? (
          <p className="min-w-0 flex-1 text-center text-[15px] wrap-break-word first-letter:uppercase">
            <ActivityTitle title={shot.title} />
          </p>
        )}
        <ViewerButton
          label="Next"
          disabled={index === shots.length - 1}
          onClick={() => {
            go(1)
          }}
        >
          <ChevronRight className="size-6" />
        </ViewerButton>
      </footer>
    </TopDialog>
  )
}

/** Fits the screen at first. A tap shows it at its real size, to pan around. */
function ZoomableShot({ shot }: { shot: Shot }) {
  const [isZoomed, setIsZoomed] = useState(false)
  return (
    <div className="flex min-h-0 flex-1 overflow-auto overscroll-contain">
      <button
        type="button"
        aria-label={isZoomed ? "Fit to screen" : "Zoom in"}
        onClick={() => {
          setIsZoomed(!isZoomed)
        }}
        className={cn(
          "m-auto shrink-0 outline-none",
          isZoomed ? "cursor-zoom-out" : "size-full cursor-zoom-in",
        )}
      >
        <img
          src={shot.url}
          alt={shot.title.replaceAll("`", "")}
          draggable={false}
          className={isZoomed ? "max-w-none" : "size-full object-contain"}
        />
      </button>
    </div>
  )
}

interface ViewerButtonProps {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

function ViewerButton({ label, children, ...props }: ViewerButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50 disabled:opacity-25"
      {...props}
    >
      {children}
    </button>
  )
}
