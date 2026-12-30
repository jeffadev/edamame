import { cn } from "cn"
import type { KeyboardEvent, ReactNode } from "react"

function openOnTop(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
  return () => {
    // Puts the focus back where it was.
    dialog?.close()
  }
}

interface TopDialogProps {
  label: string
  onClose: () => void
  onKeyDown?: (event: KeyboardEvent) => void
  /** False while Escape means something to what's inside. */
  closesOnEscape?: boolean
  className?: string
  children: ReactNode
}

/** Covers everything, open sheets included, for as long as it's mounted. */
export function TopDialog({
  label,
  onClose,
  onKeyDown,
  closesOnEscape = true,
  className,
  children,
}: TopDialogProps) {
  return (
    <dialog
      ref={openOnTop}
      aria-label={label}
      data-base-ui-swipe-ignore=""
      onCancel={(event) => {
        // Closing is the parent's to do, by unmounting this.
        event.preventDefault()
        if (closesOnEscape) {
          onClose()
        }
      }}
      onKeyDown={(event) => {
        // A sheet underneath listens too, and Escape would close both.
        event.stopPropagation()
        onKeyDown?.(event)
      }}
      className={cn(
        "m-0 h-(--app-height) max-h-none w-screen max-w-none flex-col bg-background text-foreground outline-none open:flex",
        className,
      )}
    >
      {children}
    </dialog>
  )
}
