import type { Pea } from "@edamame/shared/peas"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { Ref } from "react"

import { Hint } from "@/components/hint"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { useLive } from "@/lib/live/store"

import { ScreenSignal } from "./screen-signal"

interface ThreadHeaderProps {
  pea: Pea
  onOpenCard: () => void
  ref: Ref<HTMLElement>
}

const MAX_BADGE = 99

export function ThreadHeader({ pea, onOpenCard, ref }: ThreadHeaderProps) {
  const unreadElsewhere = useLive((state) =>
    Object.values(state.peas).reduce(
      (sum, other) => sum + (other.id === pea.id ? 0 : other.unreadCount),
      0,
    ),
  )
  return (
    <header
      ref={ref}
      // In landscape the keyboard can leave no room between the bars.
      className="absolute inset-x-0 top-0 z-10 flex justify-center border-b blur-bar pt-(--safe-top) [@container(height<12rem)]:hidden"
    >
      <Link
        to="/"
        aria-label={
          unreadElsewhere > 0
            ? `Back to peas, ${String(unreadElsewhere)} unread`
            : "Back to peas"
        }
        className="absolute top-(--safe-top) left-1 flex h-13 min-w-11 items-center rounded-full pr-2 text-tint transition-[background-color,opacity] outline-none hover:bg-tint/10 focus-visible:ring-2 focus-visible:ring-ring active:opacity-50 wide:hidden"
      >
        <ChevronLeft className="size-9" />
        {unreadElsewhere > 0 && (
          <span className="-ml-1 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] text-primary-foreground tabular-nums">
            {Math.min(unreadElsewhere, MAX_BADGE)}
          </span>
        )}
      </Link>
      <Hint text="Contact card">
        <button
          type="button"
          onClick={onOpenCard}
          aria-label={`${pea.name}, contact card`}
          className="flex flex-col items-center gap-0.5 rounded-2xl px-4 pt-1.5 pb-2 transition-[background-color,opacity] outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
        >
          <PeaAvatar seed={pea.avatarSeed} hue={pea.hue} className="size-13" />
          <span className="flex max-w-60 items-center text-[13px]">
            <span className="truncate">{pea.name}</span>
            <ChevronRight
              aria-hidden="true"
              className="-mr-1 size-3.5 shrink-0 text-muted-foreground"
            />
          </span>
        </button>
      </Hint>
      <ScreenSignal peaId={pea.id} />
    </header>
  )
}
