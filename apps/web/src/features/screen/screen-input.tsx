import { cn } from "cn"
import { ClipboardPaste } from "lucide-react"
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react"

import { IconButton } from "@/components/icon-button"
import { SheetButton } from "@/components/sheet"
import { useMediaQuery } from "@/hooks/use-media-query"

import { PhoneKeyboard } from "./phone-keyboard"

/** Each character takes a pair of key events on the live connection. */
const PASTE_LIMIT = 4096

function pasteProblem(text: string) {
  if (text.length > PASTE_LIMIT) {
    return "Paste up to 4,096 characters at a time."
  }
  // Return can submit a form, and Tab can put the rest in another box.
  if (/\p{Control}/u.test(text)) {
    return "Use a single line without tabs or control characters."
  }
  // The desktop remaps keys outside its US layout and can silently drop them.
  if (/[^ -~]/u.test(text)) {
    return "Use only ASCII letters, numbers, spaces and symbols."
  }
  return null
}

interface ScreenInputProps {
  leading?: ReactNode
  trailing?: ReactNode
  onKey: (keysym: number) => void
  onDone: () => void
}

/** The device pastes into a masked field. Nothing leaves it until confirmed. */
export function ScreenInput({
  leading,
  trailing,
  onKey,
  onDone,
}: ScreenInputProps) {
  const isTouch = useMediaQuery("(pointer: coarse)")
  const [isOpen, setIsOpen] = useState(false)
  const [hasText, setHasText] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const description = useId()
  const fieldRef = useRef<HTMLInputElement>(null)
  const incoming = useRef("")

  useLayoutEffect(() => {
    const field = fieldRef.current
    if (!field) {
      return
    }
    field.value = incoming.current
    incoming.current = ""
    field.focus({ preventScroll: true })
    return () => {
      field.value = ""
    }
  }, [isOpen])

  function prepare(text: string) {
    const problem = pasteProblem(text)
    setError(problem)
    setHasText(!problem && text !== "")
    return problem ? "" : text
  }

  function open(text: string) {
    incoming.current = prepare(text)
    setIsOpen(true)
  }

  function close() {
    setIsOpen(false)
    onDone()
  }

  function paste() {
    const field = fieldRef.current
    if (!field?.value || pasteProblem(field.value)) {
      return
    }
    // Printable ASCII keysyms are the character codes. Leave the computer's
    // shared clipboard alone, especially when this is a password.
    try {
      for (const character of field.value) {
        onKey(character.charCodeAt(0))
      }
    } catch {
      field.value = ""
      setHasText(false)
      setError("Check the computer. Only part of the text may have been typed.")
      return
    }
    close()
  }

  if (!isOpen) {
    return (
      <>
        {leading}
        <IconButton
          label="Paste from device"
          onClick={() => {
            open("")
          }}
        >
          <ClipboardPaste className="size-5.5" />
        </IconButton>
        {isTouch && <PhoneKeyboard onKey={onKey} onPaste={open} />}
        {trailing}
      </>
    )
  }

  return (
    <div className="mx-auto w-full max-w-lg min-w-0 pb-1">
      <div className="flex items-center">
        <SheetButton onClick={close}>Cancel</SheetButton>
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl bg-card px-3 text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring/60 hover:bg-muted">
          <ClipboardPaste aria-hidden="true" className="size-4.5 shrink-0" />
          <input
            ref={fieldRef}
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Text to paste"
            aria-describedby={description}
            aria-invalid={error !== null}
            placeholder="Paste here"
            onPaste={(event) => {
              // Inspect the original text before a password field drops line breaks.
              event.preventDefault()
              event.currentTarget.value = prepare(
                event.clipboardData.getData("text/plain"),
              )
            }}
            onDrop={(event) => {
              event.preventDefault()
            }}
            onChange={(event) => {
              const { nativeEvent } = event
              if (
                nativeEvent instanceof InputEvent &&
                nativeEvent.inputType === "insertFromPaste"
              ) {
                event.currentTarget.value = prepare(nativeEvent.data ?? "")
                return
              }
              const text = event.currentTarget.value
              setHasText(text !== "")
              setError(pasteProblem(text))
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault()
                close()
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        <SheetButton
          isStrong
          disabled={!hasText || error !== null}
          onClick={paste}
        >
          Paste
        </SheetButton>
      </div>
      <p
        id={description}
        role={error ? "alert" : undefined}
        className={cn(
          "pt-1 text-center text-[13px] text-pretty",
          error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {error ?? "Check the site and the selected field."}
      </p>
    </div>
  )
}
