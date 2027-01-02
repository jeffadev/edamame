import type { Pea } from "@edamame/shared/peas"
import { cn } from "cn"
import { ArrowUp, Plus, Square } from "lucide-react"
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type Ref,
  useRef,
} from "react"

import { PRIMARY_PRESS } from "@/components/control-styles"
import { Hint } from "@/components/hint"
import { api } from "@/lib/api/client"
import { putPea, sendMessage } from "@/lib/live/actions"
import { isBusy } from "@/lib/pea-status"
import { runAction } from "@/lib/run-action"

import { DraftAttachments } from "./draft-attachments"
import { useAutoGrow } from "./use-auto-grow"
import { useDraft } from "./use-draft"

interface ComposerProps {
  pea: Pea
  onSent: () => void
  ref: Ref<HTMLDivElement>
}

/** On a phone, return adds a line; with a real keyboard, it sends. */
function returnSends() {
  return window.matchMedia("(pointer: fine)").matches
}

const ROUND_BUTTON =
  "relative flex size-7.5 shrink-0 items-center justify-center rounded-full after:absolute after:-inset-[7px]"

export function Composer({ pea, onSent, ref }: ComposerProps) {
  const { draft, setText, addFiles, removeAttachment, uploading, clear } =
    useDraft(pea.id)
  const fileRef = useRef<HTMLInputElement>(null)
  const textRef = useAutoGrow(draft.text)
  const hasContent = draft.text.trim() !== "" || draft.attachments.length > 0
  const canSend = hasContent && uploading === 0
  const canStop = isBusy(pea.status)

  function send() {
    if (!canSend) {
      return
    }
    clear()
    void sendMessage(pea.id, draft)
    onSent()
    // Keeps the phone keyboard up after tapping the button.
    textRef.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    const isPlainReturn =
      event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
    if (isPlainReturn && returnSends()) {
      event.preventDefault()
      send()
    }
  }

  function onPaste(event: ClipboardEvent) {
    const files = [...event.clipboardData.files]
    if (files.length > 0) {
      event.preventDefault()
      addFiles(files)
    }
  }

  return (
    <div
      ref={ref}
      className="absolute inset-x-0 bottom-0 z-10 blur-bar pb-(--safe-bottom)"
    >
      <div className="flex items-end gap-1 py-2 pr-3 pl-1">
        <Hint text="Attach a file" side="top">
          <button
            type="button"
            aria-label="Attach a file"
            onClick={() => fileRef.current?.click()}
            className="group -my-1 flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
          >
            <span className="flex size-8.5 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors group-hover:bg-secondary-hover group-hover:text-foreground">
              <Plus className="size-5.5" strokeWidth={2.5} />
            </span>
          </button>
        </Hint>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])])
            event.target.value = ""
          }}
        />
        <div className="min-w-0 flex-1 rounded-[1.25rem] border border-input bg-background/40">
          <DraftAttachments
            attachments={draft.attachments}
            uploading={uploading}
            onRemove={removeAttachment}
          />
          <div className="flex items-end gap-1.5 pr-1 pb-[3px]">
            <textarea
              ref={textRef}
              rows={1}
              aria-label={`Message ${pea.name}`}
              placeholder={`Text ${pea.name}`}
              value={draft.text}
              onChange={(event) => {
                setText(event.target.value)
              }}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              enterKeyHint={returnSends() ? "send" : "enter"}
              className="max-h-36 min-w-0 flex-1 resize-none bg-transparent pt-[7px] pb-1 pl-3.5 text-[17px] leading-[22px] outline-none placeholder:text-muted-foreground pointer-coarse:max-h-[clamp(2.25rem,calc(var(--app-height)-var(--safe-top)-10rem),9rem)]"
            />
            {canStop && (
              <Hint text={`Stop ${pea.name}`} side="top">
                <button
                  type="button"
                  aria-label={`Stop ${pea.name}`}
                  onClick={() =>
                    void runAction(async () => {
                      putPea(await api().stopPea(pea.id))
                    })
                  }
                  className={cn(
                    ROUND_BUTTON,
                    "bg-foreground text-background transition-[background-color,opacity] outline-none hover:bg-foreground/85 focus-visible:ring-2 focus-visible:ring-ring active:opacity-60",
                  )}
                >
                  <Square className="size-3 fill-current" />
                </button>
              </Hint>
            )}
            {/* Always there: Stop must never slide into the spot just tapped to send. */}
            <Hint text="Send" side="top">
              <button
                type="button"
                aria-label="Send"
                disabled={!canSend}
                // Tapping must not close the phone keyboard first.
                onPointerDown={(event) => {
                  event.preventDefault()
                }}
                onClick={send}
                className={cn(ROUND_BUTTON, PRIMARY_PRESS)}
              >
                <ArrowUp className="size-4.5" strokeWidth={2.5} />
              </button>
            </Hint>
          </div>
        </div>
      </div>
    </div>
  )
}
