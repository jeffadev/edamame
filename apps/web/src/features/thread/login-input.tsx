import { LOGIN_VALUE_MAX, type LoginField } from "@edamame/shared/logins"
import { Eye, EyeOff } from "lucide-react"
import { type KeyboardEvent, useState } from "react"

import { IconButton } from "@/components/icon-button"

interface LoginInputProps {
  id: string
  field: LoginField
  value: string
  readOnly: boolean
  onChange: (value: string) => void
  /** Return goes to the next field. Without one, it sends the form. */
  onNext?: () => void
}

/** Has no `name`, so no browser can put the value in a URL. */
export function LoginInput({
  id,
  field,
  value,
  readOnly,
  onChange,
  onNext,
}: LoginInputProps) {
  const [isShown, setIsShown] = useState(false)
  const isSecret = field.kind !== "text"
  const Icon = isShown ? EyeOff : Eye

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && onNext) {
      event.preventDefault()
      onNext()
    }
  }

  return (
    <div>
      <label
        htmlFor={id}
        className="block px-1 pb-1 text-[13px] text-muted-foreground"
      >
        {field.label}
      </label>
      <div className="flex h-11 items-center rounded-xl border border-input bg-background/40 focus-within:border-ring">
        <input
          id={id}
          type={isSecret && !isShown ? "password" : "text"}
          value={value}
          readOnly={readOnly}
          maxLength={LOGIN_VALUE_MAX}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint={onNext ? "next" : "send"}
          onChange={(event) => {
            onChange(event.target.value)
          }}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[17px] outline-none"
        />
        {isSecret && (
          <IconButton
            label={`${isShown ? "Hide" : "Show"} ${field.label}`}
            hint={isShown ? "Hide" : "Show"}
            hintSide="top"
            // Tapping must not close the phone keyboard.
            onPointerDown={(event) => {
              event.preventDefault()
            }}
            onClick={() => {
              setIsShown((current) => !current)
            }}
            className="rounded-xl text-muted-foreground not-disabled:hover:bg-transparent not-disabled:hover:text-foreground"
          >
            <Icon aria-hidden="true" className="size-5" />
          </IconButton>
        )}
      </div>
    </div>
  )
}
