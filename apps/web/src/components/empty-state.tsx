import { cn } from "cn"
import type { ReactNode } from "react"

import { PeaAvatar } from "./pea/pea-avatar"

interface EmptyStateProps {
  title: string
  children: ReactNode
  /** A button, usually. */
  action?: ReactNode
  /** Which pea turns up to say so. */
  seed?: string
  /** Under other groups, instead of alone on the screen. */
  isInline?: boolean
}

export function EmptyState({
  title,
  children,
  action,
  seed = "empty-pea",
  isInline = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 px-10 text-center",
        isInline ? "py-6" : "h-full justify-center py-12",
      )}
    >
      <PeaAvatar seed={seed} hue={96} className="mb-2 size-20" />
      <h2 className="text-[20px] font-semibold">{title}</h2>
      <p className="max-w-72 text-[15px] text-pretty text-muted-foreground">
        {children}
      </p>
      {action}
    </div>
  )
}
