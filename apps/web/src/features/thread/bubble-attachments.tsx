import type { Attachment } from "@edamame/shared/thread"
import { cn } from "cn"
import { FileText } from "lucide-react"
import { useState } from "react"

import { PICTURE_PRESS } from "@/components/control-styles"
import { fileSize } from "@/lib/format"

import { previewKind } from "./attachment-preview"
import { AttachmentViewer } from "./attachment-viewer"

interface BubbleAttachmentsProps {
  attachments: Attachment[]
}

const FILE_CHIP =
  "flex max-w-64 items-center gap-3 overflow-hidden rounded-bubble bg-bubble px-3.5 py-2.5 text-left text-bubble-foreground transition-colors outline-none hover:bg-bubble-muted focus-visible:ring-2 focus-visible:ring-ring"

function FileLabel({ file }: { file: Attachment }) {
  return (
    <>
      <FileText aria-hidden="true" className="size-7 shrink-0 text-tint" />
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium">
          {file.name}
        </span>
        <span className="block text-[13px] text-muted-foreground">
          {fileSize(file.size)}
        </span>
      </span>
    </>
  )
}

/**
 * A home-screen app has no browser controls to get back from a raw file, so
 * what we can show opens over the thread. Anything else downloads right away.
 */
export function BubbleAttachments({ attachments }: BubbleAttachmentsProps) {
  const [viewed, setViewed] = useState<Attachment | null>(null)
  return (
    <>
      {attachments.map((file) =>
        previewKind(file) === null ? (
          <a
            key={file.id}
            href={file.url}
            download={file.name}
            aria-label={`Download ${file.name}`}
            className={FILE_CHIP}
          >
            <FileLabel file={file} />
          </a>
        ) : (
          <button
            key={file.id}
            type="button"
            aria-label={`Open ${file.name}`}
            aria-haspopup="dialog"
            onClick={() => {
              setViewed(file)
            }}
            className={
              file.kind === "image"
                ? cn(
                    PICTURE_PRESS,
                    "max-w-64 overflow-hidden rounded-bubble bg-bubble",
                  )
                : FILE_CHIP
            }
          >
            {file.kind === "image" ? (
              <img
                src={file.url}
                alt={file.name}
                className="max-h-80 min-h-16 w-full object-cover"
              />
            ) : (
              <FileLabel file={file} />
            )}
          </button>
        ),
      )}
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
