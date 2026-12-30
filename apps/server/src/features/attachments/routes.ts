import { API } from "@edamame/shared/routes"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"

import type { AppDeps } from "../../deps"
import { AppError, BadRequestError } from "../../lib/errors"
import { attachmentParams } from "../../lib/params"
import { validate } from "../../lib/validate"
import { MAX_FILE_BYTES } from "./service"

const FORM_OVERHEAD_BYTES = 64 * 1024

export function createAttachmentsRoutes({ attachments }: AppDeps) {
  return new Hono()
    .post(
      API.uploads,
      bodyLimit({
        maxSize: MAX_FILE_BYTES + FORM_OVERHEAD_BYTES,
        onError: () => {
          throw new AppError(413, "FILE_TOO_LARGE", "Files can be up to 25 MB")
        },
      }),
      async (c) => {
        const { file } = await c.req.parseBody()
        if (!(file instanceof File)) {
          throw new BadRequestError('Send the file as the form field "file"')
        }
        const data = await file.bytes()
        return c.json(await attachments.save(data, file.name, file.type), 201)
      },
    )
    .get(
      API.attachment(":attachmentId"),
      validate("param", attachmentParams),
      async (c) => {
        const { attachmentId } = c.req.valid("param")
        const file = await attachments.get(attachmentId)
        // Only sniffed images are shown inline. Anything else (HTML, SVG)
        // could run script on our origin, so it is always a download.
        const show = file.kind === "image" ? "inline" : "attachment"
        const name = encodeURIComponent(file.name)
        return c.body(Bun.file(attachments.filePath(file.id)).stream(), 200, {
          "content-type": file.mime,
          "content-length": String(file.size),
          "content-disposition": `${show}; filename*=UTF-8''${name}`,
          "content-security-policy": "sandbox; default-src 'none'",
          "x-content-type-options": "nosniff",
          "cache-control": "private, max-age=31536000, immutable",
        })
      },
    )
}
