import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChartNoAxesColumn, Settings } from "lucide-react"
import type { ReactNode } from "react"

const LINK_CLASS =
  "relative flex size-11 items-center justify-center rounded-full text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50 data-[status=active]:bg-card"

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
      <Link to="/usage" aria-label="Usage" className={LINK_CLASS}>
        <ChartNoAxesColumn className="size-6" />
      </Link>
      <Link to="/settings" aria-label="Settings" className={LINK_CLASS}>
        <Settings className="size-6" />
      </Link>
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
