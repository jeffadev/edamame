import type { ThreadItem } from "@edamame/shared/thread"

import type { AttachmentsService } from "../attachments/service"
import { computerUploadPath } from "../computer/service"
import type { MemoryRepository } from "../memory/repository"
import type { PeasRepository } from "../peas/repository"
import type { PeaRow } from "../peas/table"
import type { SettingsService } from "../settings/service"
import type { Skill } from "../skills/catalogue"
import { toThreadItem } from "../thread/mapping"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadRow } from "../thread/table"
import type { PromptImage } from "./cli"
import {
  buildEnvelope,
  type EnvelopeInput,
  type EnvelopeMessage,
  renderIncoming,
} from "./envelope"
import { buildSystemPrompt } from "./system-prompt"
import { renderTranscript, selectReplay } from "./transcript"

/** Base64 of this stays under the API's 5 MB image limit. */
const MAX_IMAGE_BYTES = 3_600_000
const MAX_IMAGES = 8
const RECENT_ITEMS = 60
const REPLAY_WINDOW = 1000

export interface TurnContextDeps {
  threadRepo: ThreadRepository
  peas: PeasRepository
  memories: MemoryRepository
  attachments: AttachmentsService
  settings: SettingsService
  skills: Skill[]
}

export type TurnExtras = Pick<
  EnvelopeInput,
  "notes" | "routine" | "sprouted" | "asked"
>

function isImageMime(mime: string): mime is PromptImage["mime"] {
  return ["image/png", "image/jpeg", "image/gif", "image/webp"].includes(mime)
}

function toEnvelopeMessage({ text, attachments }: ThreadRow): EnvelopeMessage {
  return {
    text,
    attachments: attachments.map((file) => ({
      ...file,
      path: computerUploadPath(file),
    })),
  }
}

/** Still to be told to the pea, so not part of the past yet. */
function isUndelivered(row: ThreadRow) {
  return row.role === "user" && row.deliveredAt === null
}

/** Gathers everything a turn is told: prompt, replay, envelope, images. */
export function createTurnContext(deps: TurnContextDeps) {
  const { threadRepo, peas, memories, attachments, settings, skills } = deps

  async function images(messages: ThreadRow[]): Promise<PromptImage[]> {
    const files = messages
      .flatMap((message) => message.attachments)
      .filter((file) => file.kind === "image" && file.size <= MAX_IMAGE_BYTES)
      .slice(-MAX_IMAGES)
    const loaded = await Promise.all(
      files.map(async ({ id, mime }) => {
        const data = await Bun.file(attachments.filePath(id)).bytes()
        return isImageMime(mime) ? [{ mime, base64: data.toBase64() }] : []
      }),
    )
    return loaded.flat()
  }

  async function systemPrompt(pea: PeaRow, runsOn: string) {
    const { userName, timezone } = await settings.get()
    const all = await peas.list()
    return buildSystemPrompt({
      pea,
      runsOn,
      userName,
      timezone,
      skills,
      memories: await memories.list(pea.id),
      summaries: await memories.openSegments(pea.id),
      others: all
        .filter((other) => other.id !== pea.id)
        .map(({ name, purpose, tagline }) => ({
          name,
          about: purpose || tagline,
        })),
    })
  }

  /** The conversation a fresh segment starts with. */
  async function replay(pea: PeaRow, isOld: (row: ThreadRow) => boolean) {
    const { userName, timezone } = await settings.get()
    const items: ThreadItem[] = (
      await threadRepo.page(pea.id, undefined, REPLAY_WINDOW)
    )
      .filter(isOld)
      .map(toThreadItem)
    const chosen = selectReplay(items, pea.summarizedThroughSeq)
    const uncovered = items.filter(
      (item) => item.seq > pea.summarizedThroughSeq,
    )
    return {
      text: renderTranscript(chosen, {
        pea: pea.name,
        user: userName,
        timezone,
      }),
      /** Something is in neither the replay nor a summary. */
      cut:
        uncovered.length === REPLAY_WINDOW || uncovered.length > chosen.length,
    }
  }

  return {
    images,
    systemPrompt,

    /** What the user sent mid-turn, as the pea gets to see it. */
    async incoming(messages: ThreadRow[], duringRoutine: boolean) {
      const { userName } = await settings.get()
      return renderIncoming(
        messages.map(toEnvelopeMessage),
        userName,
        duringRoutine,
      )
    },

    async envelope(
      pea: PeaRow,
      turnId: string,
      messages: ThreadRow[],
      extras: TurnExtras,
      fresh: boolean,
    ) {
      const { userName, timezone } = await settings.get()
      const incoming = new Set(messages.map((message) => message.id))
      const isOld = (row: ThreadRow) =>
        !incoming.has(row.id) && row.turnId !== turnId && !isUndelivered(row)
      const recent = await threadRepo.page(pea.id, undefined, RECENT_ITEMS)
      const spoken = recent.filter(
        (row) => row.type === "message" && row.role !== "system",
      )
      const past = fresh ? await replay(pea, isOld) : null
      const text = buildEnvelope({
        ...extras,
        now: Date.now(),
        timezone,
        userName,
        lastAt: spoken.findLast(isOld)?.createdAt ?? null,
        messages: messages.map(toEnvelopeMessage),
        // Tapbacks are for a turn that talks to the user.
        reactions: (extras.asked ? [] : spoken).flatMap((row) =>
          row.reactions
            .filter(({ by, createdAt }) => {
              return by === "user" && createdAt > pea.lastTurnAt
            })
            .map(({ emoji }) => ({
              emoji,
              on: row.text || (row.attachments[0]?.name ?? ""),
            })),
        ),
        replay: past?.text,
      })
      return { text, replayWasCut: past?.cut ?? false }
    },
  }
}

export type TurnContext = ReturnType<typeof createTurnContext>
