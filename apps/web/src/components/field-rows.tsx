import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"

interface FieldRowProps {
  label: string
  children: ReactNode
  /** Label above the control instead of beside it. */
  isStacked?: boolean
}

/** A labelled control inside a Group. */
export function FieldRow({
  label,
  children,
  isStacked = false,
}: FieldRowProps) {
  return (
    <label
      className={cn(
        "flex min-h-12 px-4 text-[17px] transition-colors hover:bg-accent/50",
        isStacked ? "flex-col py-2.5" : "items-center gap-4",
      )}
    >
      <span
        className={cn(
          "shrink-0",
          isStacked && "text-[13px] text-muted-foreground",
        )}
      >
        {label}
      </span>
      {children}
    </label>
  )
}

/** Borderless inputs: the row is the box. 16px+ text stops iOS zooming in. */
export function RowInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-12 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

/**
 * Grows with its text. While you type on a phone it stops at what fits in a
 * sheet above the keyboard, and scrolls inside, so the cursor stays in sight.
 */
export function RowTextarea({
  className,
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "field-sizing-content min-h-16 w-full resize-none bg-transparent pt-1 text-[17px] leading-snug outline-none placeholder:text-muted-foreground pointer-coarse:focus:max-h-[max(5rem,calc(var(--app-height)-var(--safe-top)-8.5rem))]",
        className,
      )}
      {...props}
    />
  )
}

export function RowSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-12 min-w-0 flex-1 appearance-none truncate bg-transparent text-right text-[17px] text-tint outline-none **:bg-popover **:text-foreground",
        className,
      )}
      {...props}
    />
  )
}
