import type { Attachment } from "@edamame/shared/thread"
import { cn } from "cn"
import { FileText } from "lucide-react"

import { PICTURE_PRESS } from "@/components/control-styles"
import { fileSize } from "@/lib/format"

interface BubbleAttachmentsProps {
  attachments: Attachment[]
}

/** Pictures stand on their own; files get a chip. */
export function BubbleAttachments({ attachments }: BubbleAttachmentsProps) {
  return attachments.map((attachment) =>
    attachment.kind === "image" ? (
      <a
        key={attachment.id}
        href={attachment.url}
        target="_blank"
        rel="noopener"
        aria-label={`Open ${attachment.name}`}
        className={cn(
          PICTURE_PRESS,
          "block max-w-64 overflow-hidden rounded-bubble bg-bubble",
        )}
      >
        <img
          src={attachment.url}
          alt={attachment.name}
          className="max-h-80 min-h-16 w-full object-cover"
        />
      </a>
    ) : (
      <a
        key={attachment.id}
        href={attachment.url}
        download={attachment.name}
        className="flex max-w-64 items-center gap-3 rounded-bubble bg-bubble px-3.5 py-2.5 text-bubble-foreground transition-colors outline-none hover:bg-bubble-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FileText aria-hidden="true" className="size-7 shrink-0 text-tint" />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-medium">
            {attachment.name}
          </span>
          <span className="block text-[13px] text-muted-foreground">
            {fileSize(attachment.size)}
          </span>
        </span>
      </a>
    ),
  )
}
