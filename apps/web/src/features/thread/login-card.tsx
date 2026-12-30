import type { LoginRequest } from "@edamame/shared/logins"
import type { Message } from "@edamame/shared/thread"
import { LockKeyhole } from "lucide-react"

import { AskCard, AskDone } from "./ask-card"
import { LoginForm } from "./login-form"
import { useJustDone } from "./use-just-done"

interface LoginCardProps {
  message: Message
  login: LoginRequest
  /** The user has written since, so this no longer needs to stand out. */
  isAnswered: boolean
}

/** A pea at a sign-in form. What's typed here goes there, never to the pea. */
export function LoginCard({ message, login, isAnswered }: LoginCardProps) {
  const isNew = useJustDone(login.status === "filled")
  return (
    <AskCard message={message} className="w-88">
      <p className="flex items-start gap-1.5 px-2 pb-2.5 text-[15px] font-medium">
        <LockKeyhole
          aria-hidden="true"
          className="mt-[3px] size-4 shrink-0 text-tint"
          strokeWidth={2.4}
        />
        {/* Wraps, never cut short: the end of a host is what identifies it. */}
        <span className="min-w-0 wrap-anywhere select-text">{login.site}</span>
      </p>
      {login.status === "waiting" && (
        <LoginForm message={message} login={login} isAnswered={isAnswered} />
      )}
      {login.status === "filled" && (
        <AskDone
          title="Filled in"
          detail={login.saved ? "Saved for next time" : "Not saved"}
          isNew={isNew}
        />
      )}
      {login.status === "declined" && (
        <p className="px-2 pb-1.5 text-[15px] text-muted-foreground">Skipped</p>
      )}
    </AskCard>
  )
}
