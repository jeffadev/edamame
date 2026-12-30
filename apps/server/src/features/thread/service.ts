import type { Approval } from "@edamame/shared/approvals"
import type { LoginRequest } from "@edamame/shared/logins"
import type {
  Activity,
  Attachment,
  Find,
  Message,
  Reaction,
  SearchHit,
  ThreadPage,
} from "@edamame/shared/thread"

import { BadRequestError, NotFoundError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import type { PeasRepository } from "../peas/repository"
import type { Roster } from "../peas/roster"
import { buildFtsQuery } from "./fts-query"
import { toThreadItem } from "./mapping"
import { previewText } from "./preview"
import type { ThreadRepository } from "./repository"
import type { NewThreadRow, ThreadRow } from "./table"

const SEARCH_LIMIT = 50

/** Notes that wait for the user to do something. */
type RequestKind = "needs_help" | "needs_login" | "needs_approval"

export interface ThreadDeps {
  repo: ThreadRepository
  peas: PeasRepository
  roster: Roster
  bus: EventBus
}

/** The one place that writes to threads and announces it. */
export function createThreadService({ repo, peas, roster, bus }: ThreadDeps) {
  /** Text of bubbles still streaming, which the database does not have yet. */
  const live = new Map<string, string>()

  function toItem(row: ThreadRow) {
    const text = live.get(row.id)
    return toThreadItem(text === undefined ? row : { ...row, text })
  }

  function announce(
    row: ThreadRow,
    type: "thread.item" | "thread.item.updated",
  ) {
    const item = toItem(row)
    bus.publish({ type, peaId: row.peaId, item })
    return item
  }

  async function add(values: Omit<NewThreadRow, "id" | "createdAt">) {
    const row = await repo.insert({
      ...values,
      id: newId(),
      createdAt: Date.now(),
    })
    return { row, item: announce(row, "thread.item") }
  }

  async function amend(id: string, values: Partial<NewThreadRow>) {
    const row = await repo.update(id, values)
    return row && announce(row, "thread.item.updated")
  }

  async function setLastMessage(row: ThreadRow, unread: boolean) {
    await peas.update(row.peaId, {
      lastMessage: {
        text: previewText(row),
        role: row.role ?? "system",
        createdAt: row.createdAt,
      },
    })
    if (unread) {
      await peas.addUnread(row.peaId)
    }
    await roster.publish(row.peaId)
  }

  /** A note the user has to act on, so it counts as unread. */
  async function addRequest(
    values: Pick<
      NewThreadRow,
      "peaId" | "turnId" | "text" | "login" | "approval"
    > & { noteKind: RequestKind },
  ) {
    const { row } = await add({
      ...values,
      type: "message",
      role: "system",
      status: "complete",
    })
    await setLastMessage(row, true)
  }

  return {
    async page(
      peaId: string,
      before: number | undefined,
      limit: number,
    ): Promise<ThreadPage> {
      await roster.require(peaId)
      const rows = await repo.page(peaId, before, limit + 1)
      const items = rows.slice(-limit).map(toItem)
      return {
        items,
        nextBefore: rows.length > limit ? (items[0]?.seq ?? null) : null,
      }
    },

    async addUserMessage(
      peaId: string,
      turnId: string,
      text: string,
      attachments: Attachment[],
    ) {
      const { row, item } = await add({
        peaId,
        turnId,
        type: "message",
        role: "user",
        status: "complete",
        text,
        attachments,
      })
      await setLastMessage(row, false)
      return item
    },

    /** One of the small grey centred lines. */
    async addNote(
      peaId: string,
      noteKind: NonNullable<Message["noteKind"]>,
      text: string,
      turnId: string | null = null,
    ) {
      const status = noteKind === "error" ? "error" : "complete"
      const type = "message"
      await add({ peaId, turnId, type, role: "system", status, noteKind, text })
    },

    async addHelpRequest(peaId: string, turnId: string, text: string) {
      await addRequest({ peaId, turnId, text, noteKind: "needs_help" })
    },

    async addLoginRequest(
      peaId: string,
      turnId: string,
      text: string,
      login: LoginRequest,
    ) {
      await addRequest({ peaId, turnId, text, login, noteKind: "needs_login" })
    },

    async addApprovalRequest(
      peaId: string,
      turnId: string,
      text: string,
      approval: Approval,
    ) {
      const noteKind = "needs_approval"
      await addRequest({ peaId, turnId, text, approval, noteKind })
    },

    /** The message with a request of this kind, for answering it. */
    async requireRequest(messageId: string, kind: RequestKind) {
      const row = await repo.find(messageId)
      if (row?.type !== "message") {
        throw new NotFoundError("Message")
      }
      if (row.noteKind !== kind) {
        throw new BadRequestError("That message does not ask for this")
      }
      return row
    },

    /** Only the first time changes anything. */
    async markHelpDone(messageId: string) {
      const done = await repo.markHelpDone(messageId, Date.now())
      if (done) {
        return { item: announce(done, "thread.item.updated"), changed: true }
      }
      const row = await repo.find(messageId)
      if (!row) {
        throw new NotFoundError("Message")
      }
      return { item: toItem(row), changed: false }
    },

    async setLogin(messageId: string, login: LoginRequest) {
      const item = await amend(messageId, { login })
      if (!item) {
        throw new NotFoundError("Message")
      }
      return item
    },

    async setApproval(messageId: string, approval: Approval) {
      const item = await amend(messageId, { approval })
      if (!item) {
        throw new NotFoundError("Message")
      }
      return item
    },

    /** A whole message at once: a file, or a text sent with a tool. */
    async addPeaMessage(
      peaId: string,
      turnId: string,
      text: string,
      attachments: Attachment[] = [],
    ) {
      const { row } = await add({
        peaId,
        turnId,
        type: "message",
        role: "pea",
        status: "complete",
        text,
        attachments,
      })
      await setLastMessage(row, true)
    },

    /** Things to choose from, as cards. */
    async addFinds(
      peaId: string,
      turnId: string,
      finds: Find[],
      attachments: Attachment[],
    ) {
      const { row } = await add({
        peaId,
        turnId,
        type: "message",
        role: "pea",
        status: "complete",
        finds,
        attachments,
      })
      await setLastMessage(row, true)
    },

    async openBubble(peaId: string, turnId: string) {
      const { row } = await add({
        peaId,
        turnId,
        type: "message",
        role: "pea",
        status: "streaming",
      })
      live.set(row.id, "")
      return row.id
    },

    appendBubble(peaId: string, messageId: string, delta: string) {
      live.set(messageId, (live.get(messageId) ?? "") + delta)
      bus.publish({ type: "message.delta", peaId, messageId, delta })
    },

    /** Saves the text so far, in case the server dies mid-bubble. */
    async saveBubble(messageId: string) {
      const text = live.get(messageId)
      if (text !== undefined) {
        await repo.update(messageId, { text })
      }
    },

    async closeBubble(messageId: string, status: "complete" | "stopped") {
      const text = live.get(messageId) ?? ""
      const row = await repo.update(messageId, { text, status })
      live.delete(messageId)
      if (row) {
        announce(row, "thread.item.updated")
        await setLastMessage(row, true)
      }
    },

    async startActivity(
      peaId: string,
      turnId: string,
      activity: Pick<Activity, "kind" | "tool" | "title" | "input">,
    ) {
      const { row } = await add({
        ...activity,
        peaId,
        turnId,
        type: "activity",
        status: "running",
      })
      return row.id
    },

    async endActivity(
      id: string,
      end: Pick<Activity, "outputPreview"> & {
        status: "ok" | "error"
      } & Partial<Pick<Activity, "imageUrl" | "title">>,
    ) {
      await amend(id, { ...end, endedAt: Date.now() })
    },

    /** One tapback per side; null removes it. */
    async react(
      messageId: string,
      by: Reaction["by"],
      emoji: Reaction["emoji"] | null,
    ) {
      const row = await repo.find(messageId)
      if (row?.type !== "message" || row.role === "system") {
        throw new NotFoundError("Message")
      }
      const others = row.reactions.filter((reaction) => reaction.by !== by)
      const reactions = emoji
        ? [...others, { emoji, by, createdAt: Date.now() }]
        : others
      const item = await amend(messageId, { reactions })
      if (!item) {
        throw new NotFoundError("Message")
      }
      return item
    },

    async search(
      text: string,
      peaId: string | undefined,
      mode: "all" | "any" = "all",
      limit = SEARCH_LIMIT,
    ): Promise<SearchHit[]> {
      const query = buildFtsQuery(text, mode)
      const rows = query ? await repo.search(query, peaId, limit) : []
      return rows.map(({ id, ...row }) => ({ ...row, messageId: id }))
    },
  }
}

export type ThreadService = ReturnType<typeof createThreadService>
