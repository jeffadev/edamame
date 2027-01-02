import { cn } from "cn"
import {
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useState,
} from "react"

import { HintContainer } from "./hint-container"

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
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)

  useLayoutEffect(() => {
    dialog?.showModal()
    return () => {
      // Puts the focus back where it was.
      dialog?.close()
    }
  }, [dialog])

  return (
    <dialog
      ref={setDialog}
      aria-label={label}
      data-base-ui-swipe-ignore=""
      onCancel={(event) => {
        // Closing is the parent's to do, by unmounting this.
        event.preventDefault()
        // React also sends cancel to an open dialog underneath this one.
        event.stopPropagation()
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
      <HintContainer value={dialog}>{children}</HintContainer>
    </dialog>
  )
}
