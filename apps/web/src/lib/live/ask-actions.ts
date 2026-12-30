import type { AnswerApprovalInput } from "@edamame/shared/approvals"
import type { FillLoginInput } from "@edamame/shared/logins"

import { api } from "@/lib/api/client"
import { queryClient } from "@/lib/query-client"
import { QUERY_KEYS } from "@/lib/query-keys"

import { putThreadItem } from "./actions"

/** Answers to a pea that asked for something. Each one wakes the pea. */

export async function finishHelp(peaId: string, messageId: string) {
  putThreadItem(peaId, await api().helpDone(messageId))
}

/** Passes the values straight on. Don't store, cache or log `input`. */
export async function fillLogin(
  peaId: string,
  messageId: string,
  input: FillLoginInput,
) {
  putThreadItem(peaId, await api().fillLogin(messageId, input))
  if (input.save) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.logins })
  }
}

export async function declineLogin(peaId: string, messageId: string) {
  putThreadItem(peaId, await api().declineLogin(messageId))
}

export async function answerApproval(
  peaId: string,
  messageId: string,
  input: AnswerApprovalInput,
) {
  putThreadItem(peaId, await api().answerApproval(messageId, input))
  if (input.always) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cards })
  }
}
