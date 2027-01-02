import { customLook, pickLook } from "@edamame/shared/avatar-look"
import { CLIS, PEA_MODELS } from "@edamame/shared/models"
import type { CreatePeaInput } from "@edamame/shared/peas"
import type { SearchHit } from "@edamame/shared/thread"
import { THREAD_PAGE_DEFAULT } from "@edamame/shared/thread"

import { ApiError } from "@/lib/api/api-error"
import type { EdamameApi } from "@/lib/api/types"

import { cardHandlers } from "./mock-cards"
import { detailsHandlers } from "./mock-details"
import { loginHandlers } from "./mock-logins"
import { memoryAndRoutineHandlers } from "./mock-memory-routines"
import { mockScreen } from "./mock-screen"
import { updateHandlers } from "./mock-update"
import { mockUsage } from "./mock-usage"
import { helloFrom, replyTo } from "./scripts"
import { makePea } from "./seed-peas"
import { messageItem, nextId } from "./thread-builder"
import { MockTurns } from "./turns"
import { MockWorld } from "./world"

const LATENCY_MS = 120
const SPROUT_MS = 2600
const RESTART_MS = 2500
const HELLO_DELAY_MS = 900
const MOCK_PASSCODE = "edamame"
const MAX_HITS = 20

const NEW_PEAS = [
  { name: "Noor", tagline: "asks the second question" },
  { name: "Mateus", tagline: "optimist with a spreadsheet" },
  { name: "Saoirse", tagline: "knows a shortcut" },
  { name: "Ravi", tagline: "collects very small facts" },
]

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

async function respond<T>(work: () => T): Promise<T> {
  await wait(LATENCY_MS)
  return structuredClone(work())
}

function searchThreads(world: MockWorld, query: string): SearchHit[] {
  const needle = query.toLowerCase()
  const hits: SearchHit[] = []
  for (const [peaId, items] of world.threads) {
    for (const item of items) {
      if (item.type !== "message") {
        continue
      }
      const { id, text, role, createdAt } = item.message
      const at = text.toLowerCase().indexOf(needle)
      if (at !== -1) {
        const end = at + needle.length
        const snippet = `${text.slice(0, at)}<mark>${text.slice(at, end)}</mark>${text.slice(end)}`
        hits.push({
          peaId,
          seq: item.seq,
          messageId: id,
          role,
          snippet,
          createdAt,
        })
      }
    }
  }
  return hits.sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_HITS)
}

function sproutPea(world: MockWorld, turns: MockTurns, input: CreatePeaInput) {
  const sprouted = world.peas.size
  const identity = NEW_PEAS[sprouted % NEW_PEAS.length]
  const id = nextId("pea")
  const name = input.name ?? identity?.name ?? "Pip"
  const pea = makePea({
    id,
    name,
    tagline: identity?.tagline ?? "new here",
    personality:
      input.personality ??
      "You are curious and kind. You ask one good question at a time.",
    purpose: input.purpose ?? "",
    ...pickLook([...world.peas.values()], () => nextId("look")),
    model: input.model ?? world.settings.defaultModel,
  })
  world.peas.set(id, pea)
  world.threads.set(id, [])
  world.emit({ type: "pea.created", pea })
  setTimeout(() => {
    turns.play(id, helloFrom(name))
  }, HELLO_DELAY_MS)
  return pea
}

/** An in-memory server with the same interface and events as the real server. */
export function createMockApi(): EdamameApi {
  const world = new MockWorld()
  const turns = new MockTurns(world)
  let authenticated = true
  const auth = () => ({ required: true, authenticated })
  return {
    ...loginHandlers(world, turns, respond),
    ...cardHandlers(world, turns, respond),
    ...detailsHandlers(world, respond),
    ...memoryAndRoutineHandlers(world, turns, respond),
    ...updateHandlers(world, respond),
    authState: () => respond(auth),
    login: ({ passcode }) =>
      respond(() => {
        if (passcode !== MOCK_PASSCODE) {
          throw new ApiError(401, "wrong_passcode", "That’s not the passcode.")
        }
        authenticated = true
        return auth()
      }),
    logout: () =>
      respond(() => {
        authenticated = false
        return auth()
      }),
    bootstrap: () =>
      respond(() => ({
        settings: world.settings,
        peas: [...world.peas.values()],
        computer: world.computer,
        models: [...PEA_MODELS],
        clis: CLIS.map((cli) => ({
          ...cli,
          installed: true,
          version: cli.id === "claude" ? "2.1.358" : "0.180.0",
          loggedIn: true,
          hint: null,
        })),
        serverVersion: "demo",
        update: world.update,
      })),
    settings: () => respond(() => world.settings),
    updateSettings: (input) =>
      respond(() => {
        world.settings = { ...world.settings, ...input }
        return world.settings
      }),

    peas: () => respond(() => [...world.peas.values()]),
    pea: (peaId) => respond(() => world.getPea(peaId)),
    createPea: async (input) => {
      await wait(SPROUT_MS)
      return respond(() => sproutPea(world, turns, input))
    },
    updatePea: (peaId, input) => respond(() => world.patchPea(peaId, input)),
    deletePea: (peaId) =>
      respond(() => {
        turns.stop(peaId)
        world.peas.delete(peaId)
        world.threads.delete(peaId)
        world.emit({ type: "pea.deleted", peaId })
      }),
    markRead: (peaId) =>
      respond(() => world.patchPea(peaId, { unreadCount: 0 })),
    stopPea: (peaId) => {
      turns.stop(peaId)
      // Answers once the turn has wound down, like the real server.
      return respond(() => world.getPea(peaId))
    },
    refreshLook: (peaId) =>
      respond(() => {
        const pea = world.getPea(peaId)
        const others = [...world.peas.values()].filter(({ id }) => id !== peaId)
        const look = pickLook(others, () => nextId("look"), pea)
        return world.patchPea(peaId, look)
      }),
    saveLook: (peaId, input) =>
      respond(() =>
        world.patchPea(peaId, customLook(world.getPea(peaId), input)),
      ),

    thread: (peaId, query) =>
      respond(() => {
        world.getPea(peaId)
        const before = query?.before ?? Infinity
        const older = (world.threads.get(peaId) ?? []).filter(
          (item) => item.seq < before,
        )
        const items = older.slice(-(query?.limit ?? THREAD_PAGE_DEFAULT))
        const hasMore = older.length > items.length
        return { items, nextBefore: hasMore ? (items[0]?.seq ?? null) : null }
      }),
    sendMessage: (peaId, input) =>
      respond(() => {
        const attachments = (input.attachmentIds ?? []).flatMap(
          (id) => world.attachments.get(id) ?? [],
        )
        const turnId = nextId("turn")
        const item = messageItem(peaId, {
          role: "user",
          text: input.text,
          attachments,
          turnId,
        })
        world.putItem(peaId, item)
        world.patchPea(peaId, {
          lastMessage: {
            text: input.text,
            role: "user",
            createdAt: Date.now(),
          },
        })
        turns.play(peaId, replyTo(input.text))
        return { item, turnId }
      }),
    setReaction: (messageId, { emoji }) =>
      respond(() => {
        const { peaId, item } = world.findMessage(messageId)
        const kept = item.message.reactions.filter(
          (reaction) => reaction.by !== "user",
        )
        const added =
          emoji === null
            ? []
            : [{ emoji, by: "user" as const, createdAt: Date.now() }]
        const next = {
          ...item,
          message: { ...item.message, reactions: [...kept, ...added] },
        }
        world.putItem(peaId, next)
        return next
      }),
    search: (query, peaId) =>
      respond(() =>
        searchThreads(world, query).filter(
          (hit) => peaId === undefined || hit.peaId === peaId,
        ),
      ),
    upload: (file) =>
      respond(() => {
        const attachment = {
          id: nextId("att"),
          kind: file.type.startsWith("image/")
            ? ("image" as const)
            : ("file" as const),
          name: file.name,
          mime: file.type,
          size: file.size,
          url: URL.createObjectURL(file),
        }
        world.attachments.set(attachment.id, attachment)
        return attachment
      }),

    usage: (period, peaId) =>
      respond(() => mockUsage([...world.peas.values()], period, peaId)),
    problems: () => respond(() => world.problems),
    clearProblems: () =>
      respond(() => {
        world.problems = []
      }),
    // The demo has no server to keep it.
    reportProblem: () => Promise.resolve(),
    computer: () => respond(() => world.computer),
    restartComputer: () =>
      respond(() => {
        setTimeout(() => {
          world.setComputer({
            state: "running",
            detail: null,
            startedAt: Date.now(),
          })
        }, RESTART_MS)
        return world.setComputer({ state: "starting", detail: null })
      }),
    loadScreen: () => Promise.resolve(mockScreen(() => world.picture)),
    subscribe: (handlers) => world.subscribe(handlers),
  }
}
