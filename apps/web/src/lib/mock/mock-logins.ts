import type { LoginRequest, SavedLogin } from "@edamame/shared/logins"
import type { Message } from "@edamame/shared/thread"

import { ApiError } from "@/lib/api/api-error"
import type { EdamameApi } from "@/lib/api/types"

import type { Step } from "./scripts"
import { nextId } from "./thread-builder"
import type { MockTurns } from "./turns"
import { type MockWorld, notFound } from "./world"

type Handlers = Pick<
  EdamameApi,
  "helpDone" | "fillLogin" | "declineLogin" | "logins" | "deleteLogin"
>

const AFTER_HELP: Step[] = [{ type: "say", text: "thank you! I’ll take it on" }]
const AFTER_LOGIN: Step[] = [
  { type: "say", text: "I’m in!\n\nall done. you get another three weeks" },
]
const AFTER_SKIP: Step[] = [
  { type: "say", text: "no problem, I’ll leave that one with you" },
]

function putSaved(world: MockWorld, { site, fields }: LoginRequest) {
  const now = Date.now()
  const existing = world.logins.find((login) => login.site === site)
  const login: SavedLogin = {
    id: existing?.id ?? nextId("login"),
    site,
    fields,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    lastUsedAt: now,
  }
  world.logins = [...world.logins.filter((other) => other !== existing), login]
}

export function loginHandlers(
  world: MockWorld,
  turns: MockTurns,
  respond: <T>(work: () => T) => Promise<T>,
): Handlers {
  function update(messageId: string, patch: Partial<Message>, next: Step[]) {
    const { peaId, item } = world.findMessage(messageId)
    const updated = { ...item, message: { ...item.message, ...patch } }
    world.putItem(peaId, updated)
    turns.play(peaId, next)
    return updated
  }

  function waitingLogin(messageId: string) {
    const { login } = world.findMessage(messageId).item.message
    if (login?.status !== "waiting") {
      throw new ApiError(409, "already_answered", "That’s been answered.")
    }
    return login
  }

  return {
    helpDone: (messageId) =>
      respond(() => update(messageId, { helpDoneAt: Date.now() }, AFTER_HELP)),
    // What was typed goes no further than this, even in the demo.
    fillLogin: (messageId, { save }) =>
      respond(() => {
        const login: LoginRequest = {
          ...waitingLogin(messageId),
          status: "filled",
          saved: save,
          answeredAt: Date.now(),
        }
        if (save) {
          putSaved(world, login)
        }
        return update(messageId, { login }, AFTER_LOGIN)
      }),
    declineLogin: (messageId) =>
      respond(() => {
        const login: LoginRequest = {
          ...waitingLogin(messageId),
          status: "declined",
          answeredAt: Date.now(),
        }
        return update(messageId, { login }, AFTER_SKIP)
      }),
    logins: () => respond(() => world.logins),
    deleteLogin: (loginId) =>
      respond(() => {
        if (!world.logins.some((login) => login.id === loginId)) {
          throw notFound("login")
        }
        world.logins = world.logins.filter((login) => login.id !== loginId)
      }),
  }
}
