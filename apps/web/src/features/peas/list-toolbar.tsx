import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChartNoAxesColumn, Settings } from "lucide-react"
import type { ReactNode } from "react"

import { ICON_BUTTON } from "@/components/control-styles"
import { Hint } from "@/components/hint"

const LINK_CLASS = cn(ICON_BUTTON, "data-[status=active]:bg-card")

interface ListToolbarProps {
  isTitleShown: boolean
  children: ReactNode
}

export function ListToolbar({ isTitleShown, children }: ListToolbarProps) {
  return (
    <header
      className={cn(
        "absolute inset-x-0 top-0 z-10 flex h-[calc(var(--safe-top)+3.25rem)] items-center px-2 pt-(--safe-top) transition-colors",
        isTitleShown ? "border-b blur-bar" : "bg-background",
      )}
    >
      <Hint text="Usage">
        <Link to="/usage" aria-label="Usage" className={LINK_CLASS}>
          <ChartNoAxesColumn className="size-6" />
        </Link>
      </Hint>
      <Hint text="Settings">
        <Link to="/settings" aria-label="Settings" className={LINK_CLASS}>
          <Settings className="size-6" />
        </Link>
      </Hint>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold transition-opacity",
          !isTitleShown && "opacity-0",
        )}
      >
        Peas
      </span>
      <div className="ml-auto">{children}</div>
    </header>
  )
}
