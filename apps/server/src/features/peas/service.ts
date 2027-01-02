import {
  customLook,
  type LookInput,
  pickLook,
} from "@edamame/shared/avatar-look"
import type { CreatePeaInput, Pea, UpdatePeaInput } from "@edamame/shared/peas"

import { ConflictError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import { createLine } from "../../lib/line"
import { errorMessage } from "../../lib/text"
import type { AttachmentsService } from "../attachments/service"
import type { ReportProblem } from "../diagnostics/problem"
import type { Clis } from "../engine/clis"
import type { Engine } from "../engine/engine"
import type { MemoryRepository } from "../memory/repository"
import type { RoutinesRepository } from "../routines/repository"
import type { SettingsService } from "../settings/service"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadService } from "../thread/service"
import type { InventIdentity } from "./naming"
import type { PeasRepository } from "./repository"
import type { Roster } from "./roster"
import { uniqueSlug } from "./slug"
import type { PeaRow } from "./table"

/** Changing any of these changes the system prompt or who answers. */
const PERSONA_FIELDS = ["name", "personality", "purpose", "model"] as const

export interface Origin {
  createdBy: Pea["createdBy"]
  parent?: PeaRow
  /** What the new pea should say first. */
  intro?: string
}

export interface PeasDeps {
  repo: PeasRepository
  roster: Roster
  bus: EventBus
  settings: SettingsService
  inventIdentity: InventIdentity
  engine: Engine
  clis: Clis
  thread: ThreadService
  attachments: AttachmentsService
  threadRepo: ThreadRepository
  memories: MemoryRepository
  routines: RoutinesRepository
  report: ReportProblem
}

export function createPeasService(deps: PeasDeps) {
  const { repo, roster, bus, settings, engine, thread, clis } = deps
  /** Peas sprout one at a time, so names and the limit cannot race. */
  const sproutInLine = createLine()
  /** One at a time so the next random pick sees every colour in use. */
  const lookInLine = createLine()

  async function sprout(input: CreatePeaInput, origin: Origin): Promise<Pea> {
    const { maxPeas, defaultModel, userName } = await settings.get()
    const others = await repo.list()
    if (others.length >= maxPeas) {
      throw new ConflictError(
        `${String(maxPeas)} peas is the limit. Compost one first.`,
      )
    }
    const id = newId()
    const taken = others.map((pea) => pea.name)
    const model = input.model ?? defaultModel
    const wishes = { ...input, model }
    const invented = await deps.inventIdentity(id, wishes, taken)
    const now = Date.now()
    const name = input.name ?? invented.name
    const row = {
      id,
      name,
      slug: uniqueSlug(name, new Set(others.map((pea) => pea.slug))),
      tagline: invented.tagline,
      personality: input.personality ?? invented.personality,
      purpose: input.purpose ?? "",
      model,
      parentId: origin.parent?.id ?? null,
      createdBy: origin.createdBy,
      createdAt: now,
      updatedAt: now,
    }
    await lookInLine(async () => {
      // Read again: a look may have changed while the pea was being invented.
      await repo.insert({ ...row, ...pickLook(await repo.list(), newId) })
    })
    const pea = await roster.get(id)
    bus.publish({ type: "pea.created", pea })
    if (origin.parent) {
      const note = `${origin.parent.name} sprouted ${name}`
      await thread.addNote(id, "pea_sprouted", note)
      await thread.addNote(origin.parent.id, "pea_sprouted", note)
    }
    engine.enqueueIntro(id, {
      by: origin.parent?.name ?? userName,
      intro: origin.intro ?? "",
    })
    return pea
  }

  function create(input: CreatePeaInput, origin: Origin): Promise<Pea> {
    return sproutInLine(() => sprout(input, origin))
  }

  function needsFreshSegment(before: PeaRow, input: UpdatePeaInput) {
    const { model = before.model } = input
    return (
      !clis.canShareSession(before.model, model) ||
      PERSONA_FIELDS.some(
        (field) => input[field] !== undefined && input[field] !== before[field],
      )
    )
  }

  return {
    create,

    /** The very first start brings one pea; if all are composted, that stays so. */
    async ensureFirstPea() {
      if (await settings.isFirstPeaDone()) {
        return
      }
      if ((await repo.count()) === 0) {
        await create({}, { createdBy: "system" })
      }
      await settings.markFirstPeaDone()
    },

    async update(id: string, input: UpdatePeaInput): Promise<Pea> {
      const before = await roster.require(id)
      await repo.update(id, { ...input, updatedAt: Date.now() })
      if (needsFreshSegment(before, input)) {
        await repo.resetSegment(id)
      }
      if (input.name !== undefined && input.name !== before.name) {
        const note = `${before.name} is now called ${input.name}`
        await thread.addNote(id, "pea_renamed", note)
      }
      await roster.publish(id)
      return await roster.get(id)
    },

    /** Use the chosen look, or pick one unlike the other peas'. */
    refreshLook(id: string, input?: LookInput): Promise<Pea> {
      return lookInLine(async () => {
        const current = await roster.require(id)
        const look = input
          ? customLook(current, input)
          : pickLook(
              (await repo.list()).filter((other) => other.id !== id),
              newId,
              current,
            )
        await repo.update(id, { ...look, updatedAt: Date.now() })
        await roster.publish(id)
        return await roster.get(id)
      })
    },

    async markRead(id: string): Promise<Pea> {
      const pea = await roster.require(id)
      if (pea.unreadCount > 0) {
        await repo.update(id, { unreadCount: 0 })
        await roster.publish(id)
      }
      return await roster.get(id)
    },

    async stop(id: string): Promise<Pea> {
      await roster.require(id)
      await engine.stop(id)
      return await roster.get(id)
    },

    /** Composts a pea. Its usage history stays. */
    async remove(id: string): Promise<void> {
      await roster.require(id)
      await engine.remove(id)
      for (const routineId of await deps.routines.removeAll(id)) {
        bus.publish({ type: "routine.deleted", routineId, peaId: id })
      }
      await deps.attachments.removeMany(await deps.threadRepo.removeAll(id))
      await deps.memories.removeAll(id)
      const children = await repo.remove(id)
      roster.forget(id)
      bus.publish({ type: "pea.deleted", peaId: id })
      // All of them: its model may have changed over time.
      for (const cli of clis.list()) {
        await cli.forget(id).catch((error: unknown) => {
          console.error("Could not delete CLI sessions:", errorMessage(error))
          deps.report({
            kind: "internal_error",
            where: "peas.forget",
            error,
            context: { cli: cli.id },
          })
        })
      }
      for (const childId of children) {
        await roster.publish(childId)
      }
    },
  }
}

export type PeasService = ReturnType<typeof createPeasService>
