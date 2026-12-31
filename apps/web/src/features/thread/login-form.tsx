import type { LoginRequest } from "@edamame/shared/logins"
import type { Message } from "@edamame/shared/thread"
import { type SubmitEvent, useId } from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"

import { LoginInput } from "./login-input"
import { useLoginForm } from "./use-login-form"

interface LoginFormProps {
  message: Message
  login: LoginRequest
  isAnswered: boolean
}

export function LoginForm({ message, login, isAnswered }: LoginFormProps) {
  const id = useId()
  const form = useLoginForm(message, login)
  const lastIndex = login.fields.length - 1
  const isBusy = form.busy !== null

  function onSubmit(event: SubmitEvent) {
    event.preventDefault()
    form.send()
  }

  return (
    <form autoComplete="off" onSubmit={onSubmit}>
      <div className="flex flex-col gap-2.5 px-1">
        {login.fields.map((field, index) => (
          <LoginInput
            key={field.key}
            id={`${id}-${String(index)}`}
            field={field}
            value={form.values[field.key] ?? ""}
            readOnly={isBusy}
            onChange={(value) => {
              form.setValue(field.key, value)
            }}
            onNext={
              index < lastIndex
                ? () => {
                    document
                      .getElementById(`${id}-${String(index + 1)}`)
                      ?.focus()
                  }
                : undefined
            }
          />
        ))}
      </div>
      <label className="group flex min-h-11 items-center gap-2.5 px-2 text-[15px]">
        <Checkbox
          checked={form.save}
          disabled={isBusy}
          onCheckedChange={form.setSave}
          className="size-5 group-hover:border-ring"
        />
        Save for next time
      </label>
      {form.error !== null && (
        <p
          role="alert"
          className="px-2 pb-2.5 text-[15px] text-pretty text-destructive"
        >
          {form.error}
        </p>
      )}
      <div className="flex gap-1.5">
        <Button
          type="button"
          variant="ghost"
          disabled={isBusy}
          onClick={form.decline}
          className="h-11 flex-1 text-[17px] text-muted-foreground"
        >
          Not now
        </Button>
        <Button
          type="submit"
          variant={isAnswered && !form.isComplete ? "secondary" : "default"}
          disabled={!form.isComplete || isBusy}
          className="h-11 flex-1 text-[17px]"
        >
          {form.busy === "sending" ? "Sending…" : "Send"}
        </Button>
      </div>
    </form>
  )
}
