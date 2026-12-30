import type { Pea } from "@edamame/shared/peas"

import { NotFoundError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import type { PeasRepository } from "./repository"
import type { PeaRow } from "./table"

type TurnStatus = Exclude<Pea["status"], "idle" | "tidying">

interface Presence {
  turn: { status: TurnStatus; detail: string | null } | null
  tidying: boolean
}

const IDLE: Presence = { turn: null, tidying: false }

/**
 * Pea rows plus what each pea is doing right now. Presence lives in memory
 * only, so after a restart every pea is idle by construction.
 */
export function createRoster(repo: PeasRepository, bus: EventBus) {
  const presence = new Map<string, Presence>()

  function view(row: PeaRow): Pea {
    const { turn, tidying } = presence.get(row.id) ?? IDLE
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      tagline: row.tagline,
      personality: row.personality,
      purpose: row.purpose,
      model: row.model,
      avatarSeed: row.avatarSeed,
      hue: row.hue,
      parentId: row.parentId,
      createdBy: row.createdBy,
      status: turn?.status ?? (tidying ? "tidying" : "idle"),
      statusDetail: turn?.detail ?? null,
      unreadCount: row.unreadCount,
      lastMessage: row.lastMessage,
      pinned: row.pinned,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }
  }

  async function publish(id: string) {
    const row = await repo.find(id)
    if (row) {
      bus.publish({ type: "pea.updated", pea: view(row) })
    }
  }

  async function require(id: string) {
    const row = await repo.find(id)
    if (!row) {
      throw new NotFoundError("Pea")
    }
    return row
  }

  return {
    view,
    publish,
    require,

    async list() {
      return (await repo.list()).map(view)
    },

    async get(id: string) {
      return view(await require(id))
    },

    /** Null when no turn is running or waiting. */
    async setTurn(
      id: string,
      status: TurnStatus | null,
      detail: string | null = null,
    ) {
      const current = presence.get(id) ?? IDLE
      if (
        (current.turn?.status ?? null) === status &&
        (current.turn?.detail ?? null) === detail
      ) {
        return
      }
      presence.set(id, { ...current, turn: status && { status, detail } })
      await publish(id)
    },

    async setTidying(id: string, tidying: boolean) {
      presence.set(id, { ...(presence.get(id) ?? IDLE), tidying })
      await publish(id)
    },

    forget(id: string) {
      presence.delete(id)
    },
  }
}

export type Roster = ReturnType<typeof createRoster>
