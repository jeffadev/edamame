import { cn } from "cn"
import type { ComponentProps } from "react"

import { ICON_BUTTON } from "./control-styles"
import { Hint } from "./hint"

interface IconButtonProps extends Omit<
  ComponentProps<"button">,
  "aria-label" | "type"
> {
  /** Read out by screen readers. */
  label: string
  /** What the mouse is told, when the label is too long for that. */
  hint?: string
  hintSide?: ComponentProps<typeof Hint>["side"]
}

/** A bare icon you can press. Its name shows when a mouse rests on it. */
export function IconButton({
  label,
  hint = label,
  hintSide,
  className,
  ...props
}: IconButtonProps) {
  return (
    <Hint text={hint} side={hintSide}>
      <button
        type="button"
        aria-label={label}
        className={cn(ICON_BUTTON, className)}
        {...props}
      />
    </Hint>
  )
}
