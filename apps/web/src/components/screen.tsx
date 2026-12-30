import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronLeft } from "lucide-react"
import type { ReactNode } from "react"

interface Back {
  to: "/" | "/settings"
  label: string
}

/** Where most screens go back to. In the split view it's always in sight. */
const PEAS: Back = { to: "/", label: "Back to peas" }

interface ScreenProps {
  title: string
  children: ReactNode
  action?: ReactNode
  back?: Back
  /** False when the screen lays out its own scrolling. */
  isScrollable?: boolean
}

/** A pushed screen with a back chevron: Usage, Settings, Keychain. */
export function Screen({
  title,
  children,
  action,
  back = PEAS,
  isScrollable = true,
}: ScreenProps) {
  return (
    <div className="flex h-full flex-col">
      <header className="grid h-[calc(var(--safe-top)+3.25rem)] shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2 pt-(--safe-top)">
        <Link
          to={back.to}
          aria-label={back.label}
          className={cn(
            "flex size-11 items-center justify-center rounded-full text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50",
            back.to === "/" && "wide:invisible",
          )}
        >
          <ChevronLeft className="size-8" strokeWidth={2.2} />
        </Link>
        <h1 className="text-[17px] font-semibold">{title}</h1>
        <div className="justify-self-end">{action}</div>
      </header>
      <div
        className={cn(
          "mx-auto min-h-0 w-full max-w-2xl flex-1 px-4 pb-[calc(var(--safe-bottom)+1.5rem)]",
          isScrollable && "scroll-area",
        )}
      >
        {children}
      </div>
    </div>
  )
}
