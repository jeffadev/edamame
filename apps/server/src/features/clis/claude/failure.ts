import type { SDKAssistantMessage } from "@anthropic-ai/claude-agent-sdk"

import { type Failure, unknownFailure } from "../../engine/failure"
import { CLAUDE_LABEL } from "./label"

type ErrorCode = NonNullable<SDKAssistantMessage["error"]>

const SIGN_IN =
  "The Claude CLI on this machine needs you to sign in again (run `claude auth login` there)."

const REASONS: Partial<Record<ErrorCode, string>> = {
  authentication_failed: SIGN_IN,
  oauth_org_not_allowed: SIGN_IN,
  account_on_hold: "This Claude account is on hold.",
  verification_required: "Claude wants this account to be verified first.",
  billing_error: "Claude says there is a billing problem with this account.",
  rate_limit:
    "The Claude subscription has hit its usage limit for now. Try again later.",
  overloaded: "Claude is overloaded right now. Try again in a minute.",
  server_error: "Claude had a server problem. Try again in a minute.",
  model_not_found: "This account cannot use that model. Pick another one.",
}

/** Turns what the CLI reported into something a person can act on. */
export function explainFailure(
  code: ErrorCode | undefined,
  detail: string,
): Failure {
  const known = code && REASONS[code]
  const failure = known
    ? { reason: known, worthRetrying: false }
    : unknownFailure(CLAUDE_LABEL, detail)
  return { ...failure, code, detail }
}
