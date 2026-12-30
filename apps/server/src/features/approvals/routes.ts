import { answerApprovalInputSchema } from "@edamame/shared/approvals"
import { API } from "@edamame/shared/routes"
import { Hono } from "hono"

import type { AppDeps } from "../../deps"
import { messageParams } from "../../lib/params"
import { validate } from "../../lib/validate"

export function createApprovalsRoutes({ approvals }: AppDeps) {
  return new Hono().post(
    API.approval(":messageId"),
    validate("param", messageParams),
    validate("json", answerApprovalInputSchema),
    async (c) => {
      const { messageId } = c.req.valid("param")
      return c.json(await approvals.answer(messageId, c.req.valid("json")))
    },
  )
}
