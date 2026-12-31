import type { Attachment } from "@edamame/shared/thread"
import { FileText, X } from "lucide-react"

import { Hint } from "@/components/hint"
import { TypingPeas } from "@/components/typing-peas"

interface DraftAttachmentsProps {
  attachments: Attachment[]
  uploading: number
  onRemove: (id: string) => void
}

export function DraftAttachments({
  attachments,
  uploading,
  onRemove,
}: DraftAttachmentsProps) {
  if (attachments.length === 0 && uploading === 0) {
    return null
  }
  return (
    <ul className="flex gap-2 overflow-x-auto p-2 pb-0.5">
      {attachments.map((attachment) => (
        <li key={attachment.id} className="relative shrink-0">
          {attachment.kind === "image" ? (
            <img
              src={attachment.url}
              alt={attachment.name}
              className="size-20 rounded-xl object-cover"
            />
          ) : (
            <span className="flex h-20 w-36 flex-col justify-between rounded-xl bg-secondary p-2.5 text-[13px]">
              <FileText aria-hidden="true" className="size-6 text-tint" />
              <span className="truncate">{attachment.name}</span>
            </span>
          )}
          <Hint text="Remove" side="top">
            <button
              type="button"
              aria-label={`Remove ${attachment.name}`}
              onClick={() => {
                onRemove(attachment.id)
              }}
              className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors outline-none after:absolute after:-inset-2.5 hover:bg-black focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
            >
              <X className="size-3.5" strokeWidth={2.5} />
            </button>
          </Hint>
        </li>
      ))}
      {uploading > 0 && (
        <li
          role="status"
          aria-label="Uploading"
          className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-secondary"
        >
          <TypingPeas className="scale-75" />
        </li>
      )}
    </ul>
  )
}
