import { USER_NAME_MAX } from "@edamame/shared/settings"
import { ArrowUp } from "lucide-react"
import { type SubmitEvent, useState } from "react"

import { PeaAvatar } from "@/components/pea/pea-avatar"
import { TypingPeas } from "@/components/typing-peas"
import { api } from "@/lib/api/client"
import { putSettings } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

const GREETER = { seed: "door-4", hue: 96 }

function browserTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** First run: the peas need a name to call the user, and their timezone. */
export function WelcomeScreen() {
  const [name, setName] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const trimmed = name.trim()

  async function submit() {
    setIsSaving(true)
    await runAction(async () => {
      putSettings(
        await api().updateSettings({
          userName: trimmed,
          timezone: browserTimezone(),
        }),
      )
    })
    setIsSaving(false)
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault()
    void submit()
  }

  return (
    <main className="fixed inset-x-0 top-0 flex h-(--app-height) flex-col items-center justify-center px-8 pb-[8vh]">
      <PeaAvatar {...GREETER} className="size-24" />
      <h1 className="mt-6 text-[28px] font-bold tracking-tight">
        Welcome to edamame
      </h1>
      <p className="mt-1 text-center text-[17px] text-muted-foreground">
        What should your peas call you?
      </p>
      <form onSubmit={onSubmit} className="mt-7 w-full max-w-72">
        <div className="flex h-12 items-center rounded-full border border-input bg-card pr-1.5 pl-5 focus-within:border-ring">
          <input
            name="name"
            aria-label="Your name"
            placeholder="Your name"
            autoComplete="given-name"
            autoCapitalize="words"
            enterKeyHint="done"
            maxLength={USER_NAME_MAX}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            aria-label="That’s me"
            disabled={trimmed === "" || isSaving}
            className="relative flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-ring disabled:bg-secondary disabled:text-muted-foreground"
          >
            <ArrowUp className="size-5" strokeWidth={2.6} />
          </button>
        </div>
        <p className="mt-3 flex min-h-6 justify-center">
          {isSaving && <TypingPeas />}
        </p>
      </form>
    </main>
  )
}
