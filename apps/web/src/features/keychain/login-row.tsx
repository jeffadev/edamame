import type { SavedLogin } from "@edamame/shared/logins"
import { Trash2 } from "lucide-react"

import { Row } from "@/components/grouped-list"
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
        <button
          type="button"
          aria-label={`Delete the login for ${login.site}`}
          onClick={onDelete}
          className="-mr-3 flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </button>
      }
    />
  )
}
