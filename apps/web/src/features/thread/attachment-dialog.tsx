import type { Attachment } from "@edamame/shared/thread"
import { ChevronLeft } from "lucide-react"
import type { ReactNode } from "react"

import { ICON_BUTTON } from "@/components/control-styles"
import { TopDialog } from "@/components/top-dialog"
import { fileSize } from "@/lib/format"

interface AttachmentDialogProps {
  file: Attachment
  label: string
  backLabel: string
  onClose: () => void
  isStaticPreview?: boolean
  action?: ReactNode
  children: ReactNode
}

/** Keep the way back in the same place when saving from a preview. */
export function AttachmentDialog({
  file,
  label,
  backLabel,
  onClose,
  isStaticPreview,
  action,
  children,
}: AttachmentDialogProps) {
  return (
    <TopDialog
      label={label}
      onClose={onClose}
      className="pr-[env(safe-area-inset-right)] pb-(--safe-bottom) pl-[env(safe-area-inset-left)]"
    >
      <header className="flex shrink-0 items-center gap-2 border-b bg-bar px-2 pt-[calc(var(--safe-top)+0.5rem)] pb-2">
        <button
          type="button"
          aria-label={backLabel}
          className={ICON_BUTTON}
          onClick={onClose}
        >
          <ChevronLeft className="size-8" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[15px] font-semibold">{file.name}</h2>
          <p className="text-[13px] text-muted-foreground">
            {isStaticPreview && "Static preview · "}
            {fileSize(file.size)}
          </p>
        </div>
        {action ?? <span className="size-11 shrink-0" />}
      </header>
      {children}
    </TopDialog>
  )
}
