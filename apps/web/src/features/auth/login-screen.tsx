import { ArrowUp } from "lucide-react"
import { type SubmitEvent, useState } from "react"

import { PeaAvatar } from "@/components/pea/pea-avatar"
import { TypingPeas } from "@/components/typing-peas"
import { errorText } from "@/lib/api/api-error"
import { signIn } from "@/lib/live/sync"

const DOOR_PEAS = [
  { seed: "otis-16", hue: 205, className: "size-14 -mr-3 translate-y-2" },
  { seed: "door-4", hue: 96, className: "z-10 size-20" },
  { seed: "tomasz-11", hue: 350, className: "size-14 -ml-3 translate-y-2" },
]

export function LoginScreen() {
  const [passcode, setPasscode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)

  async function submit() {
    setIsChecking(true)
    setError(null)
    try {
      if (!(await signIn(passcode))) {
        setError("That’s not it. Try again?")
      }
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setIsChecking(false)
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault()
    void submit()
  }

  return (
    <main className="fixed inset-x-0 top-0 flex h-(--app-height) flex-col items-center justify-center px-8 pb-[8vh]">
      <div className="flex items-end">
        {DOOR_PEAS.map((pea) => (
          <PeaAvatar key={pea.seed} {...pea} />
        ))}
      </div>
      <h1 className="mt-6 text-[28px] font-bold tracking-tight">
        Who’s there?
      </h1>
      <p className="mt-1 text-center text-[17px] text-muted-foreground">
        Your peas would like the passcode, please.
      </p>
      <form onSubmit={onSubmit} className="mt-7 w-full max-w-72">
        <div className="flex h-12 items-center rounded-full border border-input bg-card pr-1.5 pl-5 focus-within:border-ring">
          <input
            type="password"
            name="passcode"
            aria-label="Passcode"
            aria-invalid={error !== null}
            aria-describedby="passcode-error"
            placeholder="Passcode"
            autoComplete="current-password"
            value={passcode}
            onChange={(event) => {
              setPasscode(event.target.value)
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            aria-label="Let me in"
            disabled={passcode === "" || isChecking}
            className="relative flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-ring disabled:bg-secondary disabled:text-muted-foreground"
          >
            <ArrowUp className="size-5" strokeWidth={2.6} />
          </button>
        </div>
        <p
          id="passcode-error"
          role="alert"
          className="mt-3 flex min-h-6 justify-center text-center text-[15px] text-destructive"
        >
          {isChecking ? <TypingPeas /> : error}
        </p>
      </form>
    </main>
  )
}
