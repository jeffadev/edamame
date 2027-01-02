import type { Attachment } from "@edamame/shared/thread"
import { cn } from "cn"
import { FileText } from "lucide-react"
import { useState } from "react"

import { PICTURE_PRESS } from "@/components/control-styles"
import { fileSize } from "@/lib/format"

import { AttachmentViewer } from "./attachment-viewer"

interface BubbleAttachmentsProps {
  attachments: Attachment[]
}

/** A home-screen app has no browser controls to get back from a raw file. */
export function BubbleAttachments({ attachments }: BubbleAttachmentsProps) {
  const [viewed, setViewed] = useState<Attachment | null>(null)
  return (
    <>
      {attachments.map((file) => (
        <button
          key={file.id}
          type="button"
          aria-label={`Open ${file.name}`}
          aria-haspopup="dialog"
          onClick={() => {
            setViewed(file)
          }}
          className={cn(
            "max-w-64 overflow-hidden rounded-bubble bg-bubble",
            file.kind === "image"
              ? PICTURE_PRESS
              : "flex items-center gap-3 px-3.5 py-2.5 text-left text-bubble-foreground transition-colors outline-none hover:bg-bubble-muted focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          {file.kind === "image" ? (
            <img
              src={file.url}
              alt={file.name}
              className="max-h-80 min-h-16 w-full object-cover"
            />
          ) : (
            <>
              <FileText
                aria-hidden="true"
                className="size-7 shrink-0 text-tint"
              />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-medium">
                  {file.name}
                </span>
                <span className="block text-[13px] text-muted-foreground">
                  {fileSize(file.size)}
                </span>
              </span>
            </>
          )}
        </button>
      ))}
      {viewed && (
        <AttachmentViewer
          file={viewed}
          onClose={() => {
            setViewed(null)
          }}
        />
      )}
    </>
  )
}
