import type { Attachment } from "@edamame/shared/thread"

// A document needs room for both the source and its parsed tree on a phone.
// The original download is available regardless of the preview limit.
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024

export function previewKind(file: Attachment) {
  // The server checks the bytes of pictures. A claimed image type is not enough.
  if (file.kind === "image") {
    return "image"
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return null
  }
  const mime = file.mime.split(";")[0]?.trim().toLowerCase()
  // A pea's PGN gets a chess-specific MIME type. Some uploads get none.
  if (mime === "application/x-chess-pgn" || /\.pgn$/i.test(file.name)) {
    return "text"
  }
  if (mime === "text/html" || /\.html?$/i.test(file.name)) {
    return "html"
  }
  if (mime?.startsWith("text/") || mime === "application/json") {
    return "text"
  }
  return null
}

export async function readAttachment(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    mode: "same-origin",
    redirect: "error",
    signal,
  })
  if (!response.ok) {
    throw new Error("Couldn’t open this file.")
  }
  return await response.blob()
}

export async function readDocument(
  url: string,
  kind: "html" | "text",
  signal: AbortSignal,
) {
  const data = await readAttachment(url, signal)
  if (data.size > MAX_DOCUMENT_BYTES) {
    return null
  }
  const source = await data.text()
  if (!source.trim()) {
    return null
  }
  if (kind === "text") {
    return source
  }
  const { previewHtml } = await import("./preview-html")
  signal.throwIfAborted()
  return previewHtml(source)
}
