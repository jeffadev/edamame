import type { Pea } from "@edamame/shared/peas"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import { memo } from "react"

import { PeaAvatar } from "@/components/pea/pea-avatar"
import { TypingPeas } from "@/components/typing-peas"
import { busyText, lastActiveAt } from "@/lib/pea-status"
import { listTime } from "@/lib/time"

import { previewText } from "./preview-text"

interface PeaRowProps {
  pea: Pea
  isSelected: boolean
}

export const PeaRow = memo(function PeaRow({ pea, isSelected }: PeaRowProps) {
  const busy = busyText(pea)
  const isUnread = pea.unreadCount > 0
  return (
    <Link
      to="/p/$peaId"
      params={{ peaId: pea.id }}
      className={cn(
        "group flex items-center pr-3 outline-none focus-visible:bg-accent active:bg-accent wide:rounded-2xl wide:pr-2",
        isSelected && "wide:bg-primary wide:active:bg-primary",
      )}
    >
      <span className="flex w-5 shrink-0 justify-center wide:w-4">
        {isUnread && (
          <span
            aria-label={`${String(pea.unreadCount)} unread`}
            role="img"
            className="size-2.5 rounded-full bg-tint"
          />
        )}
      </span>
      <PeaAvatar seed={pea.avatarSeed} hue={pea.hue} className="size-13" />
      <span className="ml-3 flex h-19 min-w-0 flex-1 flex-col justify-center border-b group-focus-visible:border-transparent wide:border-transparent">
        <span className="flex items-center gap-1">
          <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">
            {pea.name}
          </span>
          <span
            className={cn(
              "shrink-0 text-[15px] text-muted-foreground",
              isSelected && "wide:text-primary-foreground/80",
            )}
          >
            {listTime(lastActiveAt(pea))}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4.5 shrink-0 text-muted-foreground/50 wide:hidden"
          />
        </span>
        <span
          className={cn(
            "line-clamp-2 min-h-10 pr-6 text-[15px] leading-5 text-muted-foreground wide:pr-1",
            isSelected && "wide:text-primary-foreground/80",
          )}
        >
          {busy === null ? (
            previewText(pea)
          ) : (
            <span className="flex h-5 items-center gap-2">
              <TypingPeas className={cn(isSelected && "wide:brightness-200")} />
              <span className="truncate">{busy}…</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  )
})
