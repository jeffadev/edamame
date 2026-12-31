import type { Pea } from "@edamame/shared/peas"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import { memo } from "react"

import { ROW_PRESS } from "@/components/control-styles"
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
        ROW_PRESS,
        "group flex items-center pr-3 wide:rounded-2xl wide:pr-2 wide:focus-visible:ring-2 wide:focus-visible:ring-ring",
        isSelected && "wide:bg-secondary wide:hover:bg-secondary",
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
          <span className="shrink-0 text-[15px] text-muted-foreground">
            {listTime(lastActiveAt(pea))}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4.5 shrink-0 text-muted-foreground/50 wide:hidden"
          />
        </span>
        <span className="line-clamp-2 min-h-10 pr-6 text-[15px] leading-5 text-muted-foreground wide:pr-1">
          {busy === null ? (
            previewText(pea)
          ) : (
            <span className="flex h-5 items-center gap-2">
              <TypingPeas />
              <span className="truncate">{busy}…</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  )
})
