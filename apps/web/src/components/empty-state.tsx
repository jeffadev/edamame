import type { ReactNode } from "react"

import { PeaAvatar } from "./pea/pea-avatar"

interface EmptyStateProps {
  title: string
  children: ReactNode
  /** A button, usually. */
  action?: ReactNode
  /** Which pea turns up to say so. */
  seed?: string
}

export function EmptyState({
  title,
  children,
  action,
  seed = "empty-pea",
}: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-10 py-12 text-center">
      <PeaAvatar seed={seed} hue={96} className="mb-2 size-20" />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-72 text-[15px] text-pretty text-muted-foreground">
        {children}
      </p>
      {action}
    </div>
  )
}
