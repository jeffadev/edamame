import type { Attachment } from "@edamame/shared/thread"
import { Download, Share } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { ICON_BUTTON } from "@/components/control-styles"
import { EmptyState } from "@/components/empty-state"
import { Hint } from "@/components/hint"
import { LoadingPeas } from "@/components/loading-peas"
import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/copy-text"

import { AttachmentDialog } from "./attachment-dialog"
import { readAttachment } from "./attachment-preview"

interface FileDownloadProps {
  file: Attachment
  /** A chip in the thread, or just the icon in the viewer. */
  children?: ReactNode
  className?: string
}

// On an iPhone or iPad launched from the Home Screen, a download can replace
// the whole app with a file and no way back (WebKit bug 236943).
export function FileDownload({
  file,
  children,
  className = ICON_BUTTON,
}: FileDownloadProps) {
  if ("standalone" in navigator && navigator.standalone === true) {
    return (
      <ShareFile file={file} className={className}>
        {children}
      </ShareFile>
    )
  }

  const link = (
    <a
      href={file.url}
      download={file.name}
      aria-label={`Download ${file.name}`}
      className={className}
    >
      {children ?? <Download className="size-5.5" />}
    </a>
  )
  return children ? link : <Hint text="Download">{link}</Hint>
}

type Sharing =
  "loading" | "failed" | "unsupported" | "copied" | "copy-failed" | File

async function share(original: File): Promise<Sharing | null> {
  try {
    if (!navigator.canShare({ files: [original] })) {
      return "unsupported"
    }
    // A slow download can outlast the tap needed to open the share sheet.
    const { userActivation } = navigator as { userActivation?: UserActivation }
    if (userActivation && !userActivation.isActive) {
      return original
    }
    await navigator.share({ files: [original] })
  } catch (error) {
    // Cancelling the share sheet just returns to the preview or thread.
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      return "unsupported"
    }
  }
  return null
}

async function save(
  file: Attachment,
  signal: AbortSignal,
): Promise<Sharing | null> {
  if (
    typeof navigator.canShare !== "function" ||
    typeof navigator.share !== "function"
  ) {
    return "unsupported"
  }

  try {
    const data = await readAttachment(file.url, signal)
    if (signal.aborted) {
      return null
    }
    return await share(new File([data], file.name, { type: file.mime }))
  } catch {
    return "failed"
  }
}

async function copyLink(file: Attachment): Promise<Sharing> {
  try {
    await copyText(new URL(file.url, location.href).href)
    return "copied"
  } catch {
    return "copy-failed"
  }
}

function ShareFile({ file, children, className }: FileDownloadProps) {
  const [state, setState] = useState<Sharing | null>(null)
  const pending = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      pending.current?.abort()
    },
    [],
  )

  function close() {
    pending.current?.abort()
    pending.current = null
    setState(null)
  }

  async function run(task: (signal: AbortSignal) => Promise<Sharing | null>) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setState("loading")
    const result = await task(controller.signal)
    if (!controller.signal.aborted) {
      pending.current = null
      setState(result)
    }
  }

  function start() {
    void run((signal) => save(file, signal))
  }

  function status(value: Sharing) {
    if (value === "loading") {
      return <LoadingPeas label="Getting file" />
    }
    if (value === "failed") {
      return (
        <EmptyState
          isInline
          title="Couldn’t get the file"
          action={
            <Button className="h-11 px-5" onClick={start}>
              Try again
            </Button>
          }
        >
          Check your connection and try again.
        </EmptyState>
      )
    }
    if (value instanceof File) {
      return (
        <EmptyState
          isInline
          title="Ready to share"
          action={
            <Button
              className="h-11 px-5"
              onClick={() => void run(() => share(value))}
            >
              Share file
            </Button>
          }
        >
          Save to Files or choose an app.
        </EmptyState>
      )
    }
    return (
      <EmptyState
        isInline
        title={value === "copied" ? "Link copied" : "Download in Safari"}
        action={
          value !== "copied" && (
            <Button
              className="h-11 px-5"
              onClick={() => void run(() => copyLink(file))}
            >
              Copy link
            </Button>
          )
        }
      >
        {value === "copy-failed"
          ? "Couldn’t copy the link. Open this chat in Safari to download the file."
          : "Open edamame in Safari, then paste the file link in the address bar."}
      </EmptyState>
    )
  }

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={`Share ${file.name}`}
        aria-haspopup="dialog"
        onClick={start}
      >
        {children ?? <Share className="size-5.5" />}
      </button>
      {state !== null && (
        <AttachmentDialog
          file={file}
          label={`Share ${file.name}`}
          backLabel={children ? "Back to chat" : "Back to preview"}
          onClose={close}
        >
          <div
            className="flex min-h-0 flex-1 scroll-area flex-col"
            aria-live="polite"
          >
            <div className="my-auto">{status(state)}</div>
          </div>
        </AttachmentDialog>
      )}
    </>
  )
}
