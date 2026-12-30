import { randomBytes, randomInt } from "node:crypto"
import { join } from "node:path"

import { eq } from "drizzle-orm"

import type { Db } from "../../db/client"
import type { Config } from "../../env"
import { AppError, UnauthorizedError } from "../../lib/errors"
import { secureEquals, sha256 } from "../../lib/secure-compare"
import { authSessions } from "./table"

export const SESSION_SECONDS = 365 * 24 * 60 * 60
const TOKEN_BYTES = 32
const PASSCODE_FILE = "passcode"
const PASSCODE_LENGTH = 10
/** No characters that look alike. */
const PASSCODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
const FREE_ATTEMPTS = 5
const LOCKOUT_BASE_MS = 5000
const LOCKOUT_MAX_MS = 5 * 60_000

function generatePasscode() {
  return Array.from(
    { length: PASSCODE_LENGTH },
    () => PASSCODE_ALPHABET[randomInt(PASSCODE_ALPHABET.length)],
  ).join("")
}

/** From the environment, or generated once and kept in the data folder. */
export async function loadPasscode(config: Config) {
  if (config.passcode !== undefined) {
    return config.passcode
  }
  const file = Bun.file(join(config.dataDir, PASSCODE_FILE))
  if (await file.exists()) {
    return (await file.text()).trim()
  }
  const passcode = generatePasscode()
  await Bun.write(file, `${passcode}\n`, { mode: 0o600 })
  console.warn(`Generated a passcode for edamame: ${passcode}`)
  return passcode
}

export function createAuthService(db: Db, enabled: boolean, passcode: string) {
  const passcodeHash = sha256(passcode)
  let failures = 0
  let lockedUntil = 0

  // Behind the front proxy all requests share one address, so the slowdown
  // is global. It only affects signing in, never a browser already signed in.
  function noteFailure() {
    failures += 1
    if (failures >= FREE_ATTEMPTS) {
      const wait = LOCKOUT_BASE_MS * 2 ** (failures - FREE_ATTEMPTS)
      lockedUntil = Date.now() + Math.min(wait, LOCKOUT_MAX_MS)
    }
  }

  return {
    enabled,

    /** Returns the token for the session cookie. */
    async login(attempt: string) {
      if (Date.now() < lockedUntil) {
        throw new AppError(
          429,
          "TOO_MANY_ATTEMPTS",
          "Too many wrong passcodes. Wait a little and try again.",
        )
      }
      if (!secureEquals(attempt, passcode)) {
        noteFailure()
        throw new UnauthorizedError("That passcode is not right")
      }
      failures = 0
      const token = randomBytes(TOKEN_BYTES).toString("base64url")
      await db.insert(authSessions).values({
        tokenHash: sha256(token),
        passcodeHash,
        createdAt: Date.now(),
      })
      return token
    },

    async logout(token: string) {
      await db
        .delete(authSessions)
        .where(eq(authSessions.tokenHash, sha256(token)))
    },

    async isSignedIn(token: string | undefined) {
      if (!enabled) {
        return true
      }
      if (token === undefined) {
        return false
      }
      const [session] = await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.tokenHash, sha256(token)))
      return (
        session?.passcodeHash === passcodeHash &&
        Date.now() - session.createdAt < SESSION_SECONDS * 1000
      )
    },
  }
}

export type AuthService = ReturnType<typeof createAuthService>
