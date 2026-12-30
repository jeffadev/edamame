import type { ComputerStatus } from "@edamame/shared/computer"
import type { ServerEvent } from "@edamame/shared/events"
import type { Pea } from "@edamame/shared/peas"
import { DEFAULT_USER_NAME, type Settings } from "@edamame/shared/settings"
import type { Attachment, ThreadItem } from "@edamame/shared/thread"

import { ApiError } from "@/lib/api/api-error"
import type { EventHandlers } from "@/lib/api/types"

import { signInPicture } from "./mock-desktop"
import { seedCards } from "./seed-cards"
import { seedDetails } from "./seed-details"
import { seedComputer, seedMemories, seedRoutines } from "./seed-extras"
import { seedLogins } from "./seed-logins"
import { seedPeas } from "./seed-peas"
import { seedThreads } from "./seed-threads"

const NOT_FOUND = 404

/**
 * Open the demo with `?welcome` to see what a new user sees first, or with
 * `?no-logins` for an empty keychain.
 */
function isAsked(flag: "welcome" | "no-logins") {
  return new URLSearchParams(window.location.search).has(flag)
}

export function notFound(thing: string) {
  return new ApiError(NOT_FOUND, "not_found", `That ${thing} isn’t here.`)
}

/** The pretend server's database, and the one place that announces changes. */
export class MockWorld {
  readonly peas = new Map<string, Pea>()
  readonly threads = new Map<string, ThreadItem[]>()
  readonly attachments = new Map<string, Attachment>()
  routines
  memories
  logins
  cards
  details
  computer
  /** What the live screen shows. */
  picture = signInPicture()
  settings: Settings = {
    userName: isAsked("welcome") ? DEFAULT_USER_NAME : "Sam",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    defaultModel: "claude-opus-5-6",
    maxPeas: 12,
  }
  private readonly listeners = new Set<EventHandlers>()

  constructor() {
    const now = Date.now()
    const threads = seedThreads(now)
    for (const pea of seedPeas(now)) {
      const items = threads[pea.id] ?? []
      this.threads.set(pea.id, items)
      this.peas.set(pea.id, { ...pea, lastMessage: lastMessageOf(items) })
    }
    this.routines = seedRoutines(now)
    this.memories = seedMemories(now)
    this.logins = isAsked("no-logins") ? [] : seedLogins(now)
    this.cards = isAsked("no-logins") ? [] : seedCards(now)
    this.details = isAsked("no-logins") ? [] : seedDetails(now)
    this.computer = seedComputer(now)
  }

  subscribe(handlers: EventHandlers) {
    this.listeners.add(handlers)
    setTimeout(() => {
      handlers.onOpen()
      handlers.onEvent({ type: "hello", serverTime: Date.now() })
    }, 50)
    return () => {
      this.listeners.delete(handlers)
    }
  }

  emit(event: ServerEvent) {
    for (const listener of this.listeners) {
      // Cloned like a real wire would, so nobody shares objects by accident.
      listener.onEvent(structuredClone(event))
    }
  }

  setComputer(patch: Partial<ComputerStatus>) {
    this.computer = { ...this.computer, ...patch }
    this.emit({ type: "computer.status", computer: this.computer })
    return this.computer
  }

  getPea(peaId: string) {
    const pea = this.peas.get(peaId)
    if (!pea) {
      throw notFound("pea")
    }
    return pea
  }

  patchPea(peaId: string, patch: Partial<Pea>) {
    const pea = { ...this.getPea(peaId), ...patch, updatedAt: Date.now() }
    this.peas.set(peaId, pea)
    this.emit({ type: "pea.updated", pea })
    return pea
  }

  /** Adds an item, or replaces the one with the same seq. */
  putItem(peaId: string, item: ThreadItem) {
    const items = this.threads.get(peaId) ?? []
    const index = items.findIndex((other) => other.seq === item.seq)
    this.threads.set(
      peaId,
      index === -1 ? [...items, item] : items.with(index, item),
    )
    this.emit({
      type: index === -1 ? "thread.item" : "thread.item.updated",
      peaId,
      item,
    })
  }

  findMessage(messageId: string) {
    for (const [peaId, items] of this.threads) {
      for (const item of items) {
        if (item.type === "message" && item.message.id === messageId) {
          return { peaId, item }
        }
      }
    }
    throw notFound("message")
  }
}

function lastMessageOf(items: ThreadItem[]): Pea["lastMessage"] {
  const last = items.findLast((item) => item.type === "message")
  return last?.type === "message"
    ? {
        text: last.message.text,
        role: last.message.role,
        createdAt: last.message.createdAt,
      }
    : null
}
