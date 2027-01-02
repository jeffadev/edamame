import type { Attachment } from "@edamame/shared/thread"
import { useEffect, useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { LoadingPeas } from "@/components/loading-peas"
import { Button } from "@/components/ui/button"

import { AttachmentDialog } from "./attachment-dialog"
import { previewKind, readDocument } from "./attachment-preview"
import { FileDownload } from "./file-download"
import { ZoomableImage } from "./zoomable-image"

interface AttachmentViewerProps {
  file: Attachment
  onClose: () => void
}

export function AttachmentViewer({ file, onClose }: AttachmentViewerProps) {
  const kind = previewKind(file)
  const [attempt, setAttempt] = useState(0)
  return (
    <AttachmentDialog
      file={file}
      label={file.name}
      backLabel="Back to chat"
      onClose={onClose}
      isStaticPreview={kind === "html"}
      action={<FileDownload file={file} />}
    >
      <Preview
        key={attempt}
        file={file}
        kind={kind}
        onRetry={() => {
          setAttempt(attempt + 1)
        }}
      />
    </AttachmentDialog>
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
            Try again or save the original file.
          </EmptyState>
        ) : (
          <EmptyState title="No preview available">
            Use the button at the top right to save this file.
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
