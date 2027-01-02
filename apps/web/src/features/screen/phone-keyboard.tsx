import { Keyboard } from "lucide-react"
import { useRef, useState } from "react"

import { IconButton } from "@/components/icon-button"

import { keyChanges } from "./key-changes"

/** Something to rub out, or backspace on an empty field says nothing. */
const PADDING = " ".repeat(64)

interface PhoneKeyboardProps {
  onKey: (keysym: number) => void
  onPaste: (text: string) => void
}

/** Brings up the phone's keyboard and passes on what's typed. */
export function PhoneKeyboard({ onKey, onPaste }: PhoneKeyboardProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const sentRef = useRef(PADDING)
  const [isUp, setIsUp] = useState(false)

  function reset(field: HTMLTextAreaElement) {
    field.value = PADDING
    field.setSelectionRange(PADDING.length, PADDING.length)
    sentRef.current = PADDING
  }

  function forward(field: HTMLTextAreaElement, isComposing: boolean) {
    for (const keysym of keyChanges(sentRef.current, field.value)) {
      onKey(keysym)
    }
    sentRef.current = field.value
    // Changing the field mid-word would confuse the phone's suggestions.
    if (!isComposing) {
      reset(field)
    }
  }

  return (
    <>
      <textarea
        ref={fieldRef}
        aria-label="Type on the screen"
        tabIndex={-1}
        defaultValue={PADDING}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onFocus={(event) => {
          setIsUp(true)
          reset(event.currentTarget)
        }}
        onBlur={() => {
          setIsUp(false)
        }}
        onPaste={(event) => {
          event.preventDefault()
          onPaste(event.clipboardData.getData("text/plain"))
        }}
        onInput={(event) => {
          const { nativeEvent } = event
          if (
            nativeEvent instanceof InputEvent &&
            nativeEvent.inputType === "insertFromPaste"
          ) {
            // Some keyboards report only the edit. Don't turn it into keys.
            reset(event.currentTarget)
            onPaste(nativeEvent.data ?? "")
            return
          }
          forward(
            event.currentTarget,
            nativeEvent instanceof InputEvent && nativeEvent.isComposing,
          )
        }}
        onCompositionEnd={(event) => {
          forward(event.currentTarget, false)
        }}
        className="pointer-events-none absolute bottom-0 left-0 size-px resize-none text-[16px] opacity-0"
      />
      <IconButton
        label="Keyboard"
        aria-pressed={isUp}
        // Tapping must not close the keyboard before the click can.
        onPointerDown={(event) => {
          event.preventDefault()
        }}
        onClick={() => {
          if (isUp) {
            fieldRef.current?.blur()
          } else {
            fieldRef.current?.focus({ preventScroll: true })
          }
        }}
        className={isUp ? "bg-secondary" : undefined}
      >
        <Keyboard className="size-6" />
      </IconButton>
    </>
  )
}
