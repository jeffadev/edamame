import type { Attachment } from "@edamame/shared/thread"
import { ChevronLeft, Download } from "lucide-react"
import { useEffect, useState } from "react"

import { ICON_BUTTON } from "@/components/control-styles"
import { EmptyState } from "@/components/empty-state"
import { Hint } from "@/components/hint"
import { LoadingPeas } from "@/components/loading-peas"
import { TopDialog } from "@/components/top-dialog"
import { Button } from "@/components/ui/button"
import { fileSize } from "@/lib/format"

import { previewKind, readDocument } from "./attachment-preview"
import { ZoomableImage } from "./zoomable-image"

interface AttachmentViewerProps {
  file: Attachment
  onClose: () => void
}

export function AttachmentViewer({ file, onClose }: AttachmentViewerProps) {
  const kind = previewKind(file)
  const [attempt, setAttempt] = useState(0)
  return (
    <TopDialog
      label={file.name}
      onClose={onClose}
      className="pr-[env(safe-area-inset-right)] pb-(--safe-bottom) pl-[env(safe-area-inset-left)]"
    >
      <header className="flex shrink-0 items-center gap-2 border-b bg-bar px-2 pt-[calc(var(--safe-top)+0.5rem)] pb-2">
        <button
          type="button"
          aria-label="Back to chat"
          className={ICON_BUTTON}
          onClick={onClose}
        >
          <ChevronLeft className="size-8" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[15px] font-semibold">{file.name}</h2>
          <p className="text-[13px] text-muted-foreground">
            {kind === "html" && "Static preview · "}
            {fileSize(file.size)}
          </p>
        </div>
        <Hint text="Download">
          <a
            href={file.url}
            download={file.name}
            aria-label={`Download ${file.name}`}
            className={ICON_BUTTON}
          >
            <Download className="size-5.5" />
          </a>
        </Hint>
      </header>
      <Preview
        key={attempt}
        file={file}
        kind={kind}
        onRetry={() => {
          setAttempt(attempt + 1)
        }}
      />
    </TopDialog>
  )
}

interface PreviewProps {
  file: Attachment
  kind: ReturnType<typeof previewKind>
  onRetry: () => void
}

function Preview({ file, kind, onRetry }: PreviewProps) {
  const [failed, setFailed] = useState(false)
  const [content, setContent] = useState<string | null>()
  useEffect(() => {
    if (kind !== "html" && kind !== "text") {
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    void readDocument(file.url, kind, signal).then(
      (text) => {
        if (!signal.aborted) {
          setContent(text)
        }
      },
      () => {
        if (!signal.aborted) {
          setFailed(true)
        }
      },
    )
    return () => {
      controller.abort()
    }
  }, [file.url, kind])

  if (failed || kind === null || content === null) {
    return (
      <div
        role={failed ? "alert" : "status"}
        className="min-h-0 flex-1 scroll-area"
      >
        {failed ? (
          <EmptyState
            title="Couldn’t open this file"
            action={
              <Button
                variant="secondary"
                className="h-11 px-5"
                onClick={onRetry}
              >
                Try again
              </Button>
            }
          >
            Try again or download the original file.
          </EmptyState>
        ) : (
          <EmptyState title="No preview available">
            Tap the download button above to open this file on your device.
          </EmptyState>
        )}
      </div>
    )
  }
  if (kind === "image") {
    return (
      <ZoomableImage
        src={file.url}
        alt={file.name}
        onError={() => {
          setFailed(true)
        }}
      />
    )
  }
  if (content === undefined) {
    return <LoadingPeas label="Opening file" />
  }
  if (kind === "html") {
    return (
      <iframe
        title={file.name}
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={content}
        className="min-h-0 w-full flex-1 bg-white [color-scheme:light]"
      />
    )
  }
  return (
    <pre className="min-h-0 flex-1 scroll-area p-4 text-sm wrap-anywhere whitespace-pre-wrap">
      {content}
    </pre>
  )
}
