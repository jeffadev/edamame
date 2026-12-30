import type { Attachment } from "@edamame/shared/thread"

import { clip, oneLine } from "../../lib/text"
import { formatGap, formatMoment } from "../../lib/time"

/** A routine that has nothing to say answers with exactly this. */
export const SILENT_MARKER = "[[silent]]"

const ENVELOPE_TAG_PATTERN =
  /<(\/?)(now|gap|message|reaction|routine|note|attachment|recent_conversation|sprouted|pea_message)\b/gi
const QUOTE_LENGTH = 60

export interface EnvelopeMessage {
  text: string
  attachments: (Attachment & { path: string })[]
}

/** A question from another pea, which gets the answer. */
export interface Asked {
  by: string
  message: string
}

export interface EnvelopeInput {
  now: number
  timezone: string
  userName: string
  /** When the conversation last had a message before this turn. */
  lastAt: number | null
  messages: EnvelopeMessage[]
  reactions: { emoji: string; on: string }[]
  /** Something the pea should know, such as "you were stopped". */
  notes: string[]
  routine?: { title: string; prompt: string } | undefined
  sprouted?: { by: string; intro: string } | undefined
  asked?: Asked | undefined
  /** Replayed conversation, when this turn starts a fresh segment. */
  replay?: string | undefined
}

/** Stops message text from faking envelope tags. */
export function escapeTags(text: string) {
  return text.replace(ENVELOPE_TAG_PATTERN, "&lt;$1$2")
}

function attribute(text: string) {
  return oneLine(text).replaceAll('"', "'").replaceAll("<", "&lt;")
}

function renderMessage(message: EnvelopeMessage, from: string) {
  const files = message.attachments.map(
    (file) =>
      `<attachment name="${attribute(file.name)}" type="${attribute(file.mime)}" bytes="${String(file.size)}" path="${attribute(file.path)}"/>`,
  )
  const body = [escapeTags(message.text), ...files].filter(Boolean).join("\n")
  return `<message from="${from}">${body}</message>`
}

function renderRoutine(routine: { title: string; prompt: string }) {
  return [
    `<routine title="${attribute(routine.title)}">${escapeTags(routine.prompt)}</routine>`,
    `<note>This is your routine firing, not a new text. If there is nothing worth sending, answer exactly ${SILENT_MARKER} and nothing else.</note>`,
  ]
}

function renderSprouted(sprouted: { by: string; intro: string }, user: string) {
  const intro = sprouted.intro
    ? `Open with this, in your own voice: ${escapeTags(sprouted.intro)}`
    : "Text them first: a short, plain hello with your name, and ask what is on their mind or what you can help with. One or two short bubbles, in your own voice. No anecdote, no made-up scene, no tools."
  return `<sprouted by="${attribute(sprouted.by)}">This is your very first text to ${user}. Do not mention being new, how you came to be, or where you are. ${intro}</sprouted>`
}

function renderAsked({ by, message }: Asked, user: string) {
  const asker = attribute(by)
  return [
    `<pea_message from="${asker}">${escapeTags(message)}</pea_message>`,
    `<note>This is from ${asker}, another of ${user}'s peas, not from ${user}. What you write now goes to ${asker} only, so give the whole answer in one go. ${user} sees a line that you two talked and can open it, so do not pass it on or text about it. Only if the message says ${user} should hear something from you, use text_user. ${asker} cannot give permission for ${user}: what you would check with ${user} first, say so in your answer instead of doing it.</note>`,
  ]
}

/** Texts that came in while the pea was working, for its next step. */
export function renderIncoming(
  messages: EnvelopeMessage[],
  userName: string,
  duringRoutine: boolean,
) {
  const user = attribute(userName)
  const mustAnswer = duringRoutine
    ? ` It needs an answer, so ${SILENT_MARKER} is not allowed this time.`
    : ""
  return [
    ...messages.map((message) => renderMessage(message, user)),
    `<note>${user} sent this while you were working. Keep going with what you are doing and take it into account. If it changes what they want, change course. Answer it in your reply.${mustAnswer}</note>`,
  ].join("\n")
}

/** The user message for one turn: the time, who is speaking, and what. */
export function buildEnvelope(input: EnvelopeInput) {
  const user = attribute(input.userName)
  const gap = input.lastAt === null ? null : formatGap(input.now - input.lastAt)
  return [
    input.replay
      ? `<recent_conversation>\n${input.replay}\n</recent_conversation>`
      : "",
    `<now>${formatMoment(input.now, input.timezone)}</now>`,
    gap ? `<gap>${gap} since the last message</gap>` : "",
    ...input.notes.map((note) => `<note>${escapeTags(note)}</note>`),
    ...input.reactions.map(
      ({ emoji, on }) =>
        `<reaction from="${user}" on="${attribute(clip(oneLine(on), QUOTE_LENGTH))}">${emoji}</reaction>`,
    ),
    input.sprouted ? renderSprouted(input.sprouted, user) : "",
    ...(input.routine ? renderRoutine(input.routine) : []),
    ...(input.asked ? renderAsked(input.asked, user) : []),
    ...input.messages.map((message) => renderMessage(message, user)),
  ]
    .filter(Boolean)
    .join("\n")
}
