import { mkdir, rm } from "node:fs/promises"
import { join } from "node:path"

import { API } from "@edamame/shared/routes"
import type { Attachment } from "@edamame/shared/thread"
import { eq, inArray } from "drizzle-orm"

import type { Db } from "../../db/client"
import { AppError, NotFoundError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import { sniffImage } from "./sniff"
import { type AttachmentRow, attachments } from "./table"

export const MAX_FILE_BYTES = 25 * 1024 * 1024
const DEFAULT_MIME = "application/octet-stream"
const NAME_MAX = 120
// eslint-disable-next-line no-control-regex -- control characters are the point
const UNSAFE_NAME_PATTERN = /[\u0000-\u001f\u007f/\\]/g

function toAttachment(row: AttachmentRow): Attachment {
  const { id, kind, name, mime, size } = row
  return { id, kind, name, mime, size, url: API.attachment(id) }
}

export function createAttachmentsService(db: Db, dataDir: string) {
  const uploadsDir = join(dataDir, "uploads")

  function filePath(id: string) {
    return join(uploadsDir, id)
  }

  return {
    filePath,

    async save(
      data: Uint8Array,
      rawName: string,
      claimedMime: string,
    ): Promise<Attachment> {
      if (data.byteLength > MAX_FILE_BYTES) {
        throw new AppError(413, "FILE_TOO_LARGE", "Files can be up to 25 MB")
      }
      const image = sniffImage(data)
      const name = rawName.replace(UNSAFE_NAME_PATTERN, "_").slice(-NAME_MAX)
      const row: AttachmentRow = {
        id: newId(),
        kind: image ? "image" : "file",
        name: name || "file",
        mime: image ?? (claimedMime || DEFAULT_MIME),
        size: data.byteLength,
        createdAt: Date.now(),
      }
      await mkdir(uploadsDir, { recursive: true })
      await Bun.write(filePath(row.id), data)
      await db.insert(attachments).values(row)
      return toAttachment(row)
    },

    async get(id: string): Promise<Attachment> {
      const [row] = await db
        .select()
        .from(attachments)
        .where(eq(attachments.id, id))
      if (!row) {
        throw new NotFoundError("Attachment")
      }
      return toAttachment(row)
    },

    async removeMany(ids: string[]): Promise<void> {
      await db.delete(attachments).where(inArray(attachments.id, ids))
      await Promise.all(ids.map((id) => rm(filePath(id), { force: true })))
    },

    /** In the order asked for; unknown ids are an error. */
    async getMany(ids: string[]): Promise<Attachment[]> {
      if (ids.length === 0) {
        return []
      }
      const rows = await db
        .select()
        .from(attachments)
        .where(inArray(attachments.id, ids))
      return ids.map((id) => {
        const row = rows.find((candidate) => candidate.id === id)
        if (!row) {
          throw new NotFoundError("Attachment")
        }
        return toAttachment(row)
      })
    },
  }
}

export type AttachmentsService = ReturnType<typeof createAttachmentsService>
