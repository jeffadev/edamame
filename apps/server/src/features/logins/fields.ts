import type { LoginField } from "@edamame/shared/logins"

import { oneLine } from "../../lib/text"
import { uniqueSlug } from "../peas/slug"

const FALLBACK_KEY = "field"
const PASSWORD_LABEL_PATTERN = /passw|passphrase/i
/** Not every "code": a postal or country code is no secret. */
const CODE_LABEL_PATTERN =
  /\b(?:pin|otp|totp|2fa|mfa|passcode|token|secret)\b|^code$|(?:one.?time|access|security|verification|authenticat\w+|backup|recovery|log.?in|sign.?in|sms|\d.digit).*\b(?:code|key)\b/i

/** Something called a password or a code is one, whatever the pea says. */
function kindOf({ label, kind }: Pick<LoginField, "label" | "kind">) {
  if (PASSWORD_LABEL_PATTERN.test(label)) {
    return "password"
  }
  return CODE_LABEL_PATTERN.test(label) ? "code" : kind
}

/** Gives every box a key of its own, and the kind its name says it is. */
export function toLoginFields(
  asked: Pick<LoginField, "label" | "kind">[],
): LoginField[] {
  const taken = new Set<string>()
  return asked.map(({ label: given, kind }) => {
    const label = oneLine(given)
    const key = uniqueSlug(label, taken, FALLBACK_KEY)
    taken.add(key)
    return { key, label, kind: kindOf({ label, kind }) }
  })
}

/** By key or label, in any case. */
export function findLoginField(fields: LoginField[], name: string) {
  const wanted = name.trim().toLowerCase()
  return (
    fields.find(({ key }) => key === wanted) ??
    fields.find(({ label }) => label.toLowerCase() === wanted)
  )
}

export function listLabels(fields: LoginField[]) {
  return fields.map(({ label }) => label).join(", ")
}
