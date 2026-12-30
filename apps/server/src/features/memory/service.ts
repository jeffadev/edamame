import type {
  CreateMemoryInput,
  Memory,
  MemoryOverview,
  UpdateMemoryInput,
} from "@edamame/shared/memories"

import { NotFoundError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import type { Roster } from "../peas/roster"
import type { ThreadRepository } from "../thread/repository"
import { matchMemories, normalizeFact } from "./match"
import type { MemoryRepository } from "./repository"

const RECALL_LIMIT = 10

export interface MemoryDeps {
  repo: MemoryRepository
  roster: Roster
  thread: ThreadRepository
  bus: EventBus
  rotateAtTokens: number
}

export function createMemoryService(deps: MemoryDeps) {
  const { repo, roster, thread, bus, rotateAtTokens } = deps

  function changed(peaId: string) {
    bus.publish({ type: "memory.changed", peaId })
  }

  async function find(id: string, peaId?: string) {
    const memory = await repo.find(id)
    if (!memory || (peaId !== undefined && memory.peaId !== peaId)) {
      throw new NotFoundError("Memory")
    }
    return memory
  }

  return {
    /** Saving the same fact again just refreshes it. */
    async create(
      peaId: string,
      input: CreateMemoryInput,
      source: Memory["source"],
    ): Promise<Memory> {
      await roster.require(peaId)
      const now = Date.now()
      const fact = normalizeFact(input.text)
      const twin = (await repo.list(peaId)).find(
        (memory) => normalizeFact(memory.text) === fact,
      )
      if (twin) {
        const pinned = twin.pinned || (input.pinned ?? false)
        await repo.update(twin.id, { pinned, updatedAt: now })
        changed(peaId)
        return { ...twin, pinned, updatedAt: now }
      }
      const memory: Memory = {
        id: newId(),
        peaId,
        text: input.text,
        kind: input.kind ?? "fact",
        pinned: input.pinned ?? false,
        source,
        createdAt: now,
        updatedAt: now,
      }
      await repo.insert(memory)
      changed(peaId)
      return memory
    },

    async update(id: string, input: UpdateMemoryInput): Promise<Memory> {
      const memory = await find(id)
      const values = { ...input, updatedAt: Date.now() }
      await repo.update(id, values)
      changed(memory.peaId)
      return { ...memory, ...values }
    },

    /** With `peaId`, only that pea's own memories can be removed. */
    async remove(id: string, peaId?: string): Promise<Memory> {
      const memory = await find(id, peaId)
      await repo.remove(id)
      changed(memory.peaId)
      return memory
    },

    list(peaId: string): Promise<Memory[]> {
      return repo.list(peaId)
    },

    async recall(peaId: string, query: string): Promise<Memory[]> {
      return matchMemories(await repo.list(peaId), query, RECALL_LIMIT)
    },

    async overview(peaId: string): Promise<MemoryOverview> {
      const pea = await roster.require(peaId)
      const open = await repo.openSegments(peaId)
      const { messageCount, firstAt } = await thread.stats(peaId)
      return {
        digest: pea.digest,
        recentSummaries: open.map(({ id, text, fromAt, toAt }) => ({
          id,
          text,
          fromAt,
          toAt,
        })),
        memories: await repo.list(peaId),
        stats: {
          messageCount,
          firstMessageAt: firstAt,
          segmentCount: (await repo.segmentStats(peaId)).count,
          contextTokens: pea.contextTokens,
          rotateAtTokens,
        },
      }
    },
  }
}

export type MemoryService = ReturnType<typeof createMemoryService>
