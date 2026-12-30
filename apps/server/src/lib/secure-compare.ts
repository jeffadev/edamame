import { createHash, timingSafeEqual } from "node:crypto"

export function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex")
}

/** Compares in constant time, whatever the lengths. */
export function secureEquals(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)))
}
