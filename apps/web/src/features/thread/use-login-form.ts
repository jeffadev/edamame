import type { LoginRequest } from "@edamame/shared/logins"
import type { Message } from "@edamame/shared/thread"
import { useState } from "react"

import { errorText } from "@/lib/api/api-error"
import { declineLogin, fillLogin } from "@/lib/live/ask-actions"

type Values = Record<string, string>

/**
 * What's typed into a login card. It lives here and nowhere else: not in a
 * store, a query or mutation cache, browser storage or a log.
 */
export function useLoginForm(message: Message, login: LoginRequest) {
  const [values, setValues] = useState<Values>({})
  const [save, setSave] = useState(true)
  const [busy, setBusy] = useState<"sending" | "declining" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isComplete = login.fields.every(({ key }) => (values[key] ?? "") !== "")

  async function answer(kind: "sending" | "declining") {
    setBusy(kind)
    setError(null)
    try {
      await (kind === "sending"
        ? fillLogin(message.peaId, message.id, { values, save })
        : declineLogin(message.peaId, message.id))
      setValues({})
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(null)
    }
  }

  return {
    values,
    save,
    busy,
    error,
    isComplete,
    setSave,
    setValue: (key: string, value: string) => {
      setValues((current) => ({ ...current, [key]: value }))
    },
    send: () => {
      if (isComplete && busy === null) {
        void answer("sending")
      }
    },
    decline: () => {
      if (busy === null) {
        void answer("declining")
      }
    },
  }
}
