import type { FillLoginInput, LoginRequest } from "@edamame/shared/logins"

import { BadRequestError, ConflictError } from "../../lib/errors"
import type { Engine } from "../engine/engine"
import type { SettingsService } from "../settings/service"
import type { ThreadService } from "../thread/service"
import { listLabels } from "./fields"
import { type LoginsService, UNSAVED_LOGIN_MINUTES } from "./service"

/** Typed as keys, these would press Enter or move on to another box. */
const CONTROL_PATTERN = /\p{Cc}/u
const ANSWERED = "This login has been answered already"

export interface LoginRequestsDeps {
  thread: ThreadService
  logins: LoginsService
  engine: Engine
  settings: SettingsService
}

/** Errors here never say what was sent: it may be a password. */
function checkValues({ fields }: LoginRequest, values: Record<string, string>) {
  const wanted = new Set(fields.map(({ key }) => key))
  const given = Object.keys(values)
  if (given.length !== wanted.size || !given.every((key) => wanted.has(key))) {
    throw new BadRequestError("Fill in every box of this login, and no others")
  }
  if (Object.values(values).some((value) => CONTROL_PATTERN.test(value))) {
    throw new BadRequestError("Line breaks and tabs cannot be typed in a login")
  }
}

/** The user's answer to a pea that asked for a login. */
export function createLoginRequests(deps: LoginRequestsDeps) {
  const { thread, logins, engine, settings } = deps
  /** Messages being answered now, so that a double click counts once. */
  const answering = new Set<string>()

  async function answer(
    messageId: string,
    decide: (request: LoginRequest) => Promise<Partial<LoginRequest>>,
    note: (request: LoginRequest, userName: string) => string,
  ) {
    if (answering.has(messageId)) {
      throw new ConflictError(ANSWERED)
    }
    answering.add(messageId)
    try {
      const { peaId, login } = await thread.requireRequest(
        messageId,
        "needs_login",
      )
      if (login?.status !== "waiting") {
        throw new ConflictError(ANSWERED)
      }
      const change = await decide(login)
      const request = { ...login, ...change, answeredAt: Date.now() }
      const item = await thread.setLogin(messageId, request)
      const { userName } = await settings.get()
      engine.enqueueNote(peaId, note(request, userName))
      return item
    } finally {
      answering.delete(messageId)
    }
  }

  return {
    fill(messageId: string, { values, save }: FillLoginInput) {
      return answer(
        messageId,
        async (request) => {
          checkValues(request, values)
          const { site, fields } = request
          await logins.store({ site, fields, values }, save)
          return { status: "filled", saved: save }
        },
        ({ site, fields }, userName) => {
          const kept = save
            ? "It is kept for next time."
            : `It is not kept: it works for ${String(UNSAVED_LOGIN_MINUTES)} minutes.`
          return `${userName} filled in the login for ${site}: ${listLabels(fields)}. Click into each box and enter it with login_type. ${kept}`
        },
      )
    },

    decline(messageId: string) {
      return answer(
        messageId,
        () => Promise.resolve({ status: "declined" }),
        ({ site }, userName) =>
          `${userName} chose not to fill in the login for ${site}. Do not ask for it again unless they bring it up. Carry on without it if you can, or say briefly what has to wait.`,
      )
    },
  }
}

export type LoginRequests = ReturnType<typeof createLoginRequests>
