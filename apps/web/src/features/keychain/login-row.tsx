import type { SavedLogin } from "@edamame/shared/logins"
import { Trash2 } from "lucide-react"

import { Row } from "@/components/grouped-list"
import { IconButton } from "@/components/icon-button"
import { dayLabel, daysAgo } from "@/lib/time"

function lastUsedText(at: number | null) {
  if (at === null) {
    return "Not used yet"
  }
  const now = Date.now()
  const day = dayLabel(at, now)
  return `Last used ${daysAgo(at, now) <= 1 ? day.toLowerCase() : day}`
}

interface LoginRowProps {
  login: SavedLogin
  onDelete: () => void
}

export function LoginRow({ login, onDelete }: LoginRowProps) {
  return (
    <Row
      title={login.site}
      detail={
        <>
          {login.fields.map((field) => field.label).join(", ")}
          <span className="block">{lastUsedText(login.lastUsedAt)}</span>
        </>
      }
      value={
        <IconButton
          label={`Delete the login for ${login.site}`}
          hint="Delete"
          onClick={onDelete}
          className="-mr-3 text-muted-foreground not-disabled:hover:bg-destructive/15 not-disabled:hover:text-destructive"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </IconButton>
      }
    />
  )
}
