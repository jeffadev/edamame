import {
  type Activity,
  peaExchange,
  type ThreadItem,
} from "@edamame/shared/thread"

import { trimMiddle } from "../../lib/text"
import { formatMoment } from "../../lib/time"
import { escapeTags } from "./envelope"

export const REPLAY_MESSAGES = 40
export const REPLAY_MAX_CHARS = 60_000
const LONG_MESSAGE_CHARS = 6000

export interface TranscriptNames {
  pea: string
  user: string
  timezone: string
}

/** Peas remember what they said to each other, not just that they talked. */
function renderActivity(activity: Activity, pea: string) {
  const line = `(${pea} ${activity.title})`
  const exchange = peaExchange(activity)
  if (!exchange) {
    return line
  }
  const [asker, other] = exchange.isAsker
    ? [pea, exchange.with]
    : [exchange.with, pea]
  const answer =
    activity.status === "ok" ? (activity.outputPreview ?? "") : "(no answer)"
  return [
    line,
    `${asker} to ${other}: ${trimMiddle(exchange.message, LONG_MESSAGE_CHARS)}`,
    `${other} to ${asker}: ${trimMiddle(answer, LONG_MESSAGE_CHARS)}`,
  ].join("\n")
}

function renderItem(item: ThreadItem, names: TranscriptNames) {
  if (item.type === "activity") {
    return renderActivity(item.activity, names.pea)
  }
  const { message } = item
  const files = message.attachments.map((file) => ` [sent ${file.name}]`)
  const text = trimMiddle(message.text, LONG_MESSAGE_CHARS) + files.join("")
  if (message.role === "system") {
    return `(${text})`
  }
  const cut = message.status === "stopped" ? " [cut off]" : ""
  return `${message.role === "user" ? names.user : names.pea}: ${text}${cut}`
}

/** Plain-text transcript with a time stamp whenever the minute changes. */
export function renderTranscript(items: ThreadItem[], names: TranscriptNames) {
  const lines: string[] = []
  let lastStamp = ""
  for (const item of items) {
    const at =
      item.type === "message" ? item.message.createdAt : item.activity.startedAt
    const stamp = formatMoment(at, names.timezone)
    if (stamp !== lastStamp) {
      lines.push(`[${stamp}]`)
      lastStamp = stamp
    }
    lines.push(escapeTags(renderItem(item, names)))
  }
  return lines.join("\n")
}

function itemLength(item: ThreadItem) {
  return item.type === "message"
    ? Math.min(item.message.text.length, LONG_MESSAGE_CHARS)
    : renderActivity(item.activity, "").length
}

/**
 * What a fresh segment replays word for word: the last ~40 messages, plus
 * anything no summary covers yet, within a size budget (newest wins).
 */
export function selectReplay(
  items: ThreadItem[],
  summarizedThroughSeq: number,
  maxChars = REPLAY_MAX_CHARS,
) {
  let messages = 0
  let chars = 0
  let start = items.length
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]
    if (!item) {
      break
    }
    const covered = item.seq <= summarizedThroughSeq
    chars += itemLength(item)
    if ((covered && messages >= REPLAY_MESSAGES) || chars > maxChars) {
      break
    }
    messages += item.type === "message" ? 1 : 0
    start = index
  }
  return items.slice(start)
}
