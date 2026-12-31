import type { Pea } from "@edamame/shared/peas"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"

import { ROW_PRESS } from "@/components/control-styles"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { TypingPeas } from "@/components/typing-peas"
import { isBusy } from "@/lib/pea-status"

interface PinnedPeasProps {
  peas: Pea[]
  selectedId: string | undefined
}

/** Big faces at the top, like pinned conversations in Messages. */
export function PinnedPeas({ peas, selectedId }: PinnedPeasProps) {
  return (
    <ul className="flex flex-wrap justify-center gap-y-3 px-3 pt-2 pb-4">
      {peas.map((pea) => (
        <li key={pea.id} className="w-1/3">
          <Link
            to="/p/$peaId"
            params={{ peaId: pea.id }}
            className={cn(
              ROW_PRESS,
              "flex flex-col items-center gap-1.5 rounded-3xl px-1 pt-2 pb-2 wide:focus-visible:ring-2 wide:focus-visible:ring-ring",
              pea.id === selectedId &&
                "wide:bg-secondary wide:hover:bg-secondary",
            )}
          >
            <span className="relative">
              <PeaAvatar
                seed={pea.avatarSeed}
                hue={pea.hue}
                className="size-22 wide:size-16"
              />
              {isBusy(pea.status) && (
                <span className="absolute -top-1 -right-3 rounded-full bg-bubble-muted px-2.5 py-2 shadow-md">
                  <TypingPeas className="scale-90" />
                </span>
              )}
            </span>
            <span className="flex max-w-full items-center gap-1.5 text-[13px]">
              {pea.unreadCount > 0 && (
                <span
                  role="img"
                  aria-label={`${String(pea.unreadCount)} unread`}
                  className="size-2 shrink-0 rounded-full bg-tint"
                />
              )}
              <span
                className={cn(
                  "truncate text-muted-foreground",
                  pea.id === selectedId && "wide:text-foreground",
                )}
              >
                {pea.name}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
