import { cn } from "cn"
import { useState } from "react"

interface InlineEditProps {
  label: string
  value: string
  placeholder?: string
  isRequired?: boolean
  onSave: (value: string) => Promise<boolean>
  className?: string
}

/** Text that's a field when you tap it. Saves on return or when you leave. */
export function InlineEdit({
  label,
  value,
  placeholder,
  isRequired = false,
  onSave,
  className,
}: InlineEditProps) {
  const [text, setText] = useState(value)

  async function commit() {
    const next = text.trim()
    if (next === value) {
      return
    }
    if ((isRequired && next === "") || !(await onSave(next))) {
      setText(value)
    }
  }

  return (
    <input
      aria-label={label}
      value={text}
      placeholder={placeholder}
      onChange={(event) => {
        setText(event.target.value)
      }}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur()
        }
      }}
      enterKeyHint="done"
      className={cn(
        "w-full rounded-xl bg-transparent px-2 text-center transition-colors outline-none placeholder:text-muted-foreground/60 hover:bg-card/70 focus:bg-card",
        className,
      )}
    />
  )
}
