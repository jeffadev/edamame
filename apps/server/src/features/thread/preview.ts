import { clip, oneLine } from "../../lib/text"
import type { ThreadRow } from "./table"

const PREVIEW_LENGTH = 140

/** A message as the list of peas shows it. */
export function previewText({
  text,
  attachments,
  finds,
}: Pick<ThreadRow, "text" | "attachments" | "finds">) {
  if (finds) {
    const titles = finds.map(({ title }) => title).join(", ")
    return clip(`Found ${titles}`, PREVIEW_LENGTH)
  }
  if (text.trim()) {
    return clip(oneLine(text), PREVIEW_LENGTH)
  }
  const [first] = attachments
  return first?.kind === "image" ? "Sent a photo" : `Sent ${first?.name ?? ""}`
}
