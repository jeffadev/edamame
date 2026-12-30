import type { AnswerApprovalInput } from "@edamame/shared/approvals"
import type { Message } from "@edamame/shared/thread"
import { useState } from "react"

import { errorText } from "@/lib/api/api-error"
import { answerApproval } from "@/lib/live/ask-actions"

export function useApproval(message: Message) {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function answer(input: AnswerApprovalInput) {
    setIsBusy(true)
    setError(null)
    try {
      await answerApproval(message.peaId, message.id, input)
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setIsBusy(false)
    }
  }

  return {
    isBusy,
    error,
    send: (input: AnswerApprovalInput) => {
      if (!isBusy) {
        void answer(input)
      }
    },
  }
}

export type ApprovalAnswer = ReturnType<typeof useApproval>
