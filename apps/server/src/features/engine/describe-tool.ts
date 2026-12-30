import type { Pea } from "@edamame/shared/peas"
import { type Activity, PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

import { clip, oneLine } from "../../lib/text"

const SUBJECT_LENGTH = 80

type Status = Extract<
  Pea["status"],
  "thinking" | "using_computer" | "browsing" | "remembering" | "sprouting"
>

interface Description {
  kind: Activity["kind"]
  status: Status
  /** Past tense, for the activity line. */
  title: (subject: string) => string
  /** Present tense, for the presence line. */
  doing: (subject: string) => string
  /** Instead of the title when it did not work, if that would be untrue. */
  failed?: (subject: string) => string
  /** The input field that says what it was about, or the first one given. */
  subject?: string | string[]
}

const DESCRIPTIONS: Record<string, Description> = {
  computer_exec: {
    kind: "computer",
    status: "using_computer",
    subject: "command",
    title: (command) => `ran \`${command}\``,
    doing: (command) => `running ${command}`,
  },
  computer_write_file: {
    kind: "computer",
    status: "using_computer",
    subject: "path",
    title: (path) => `wrote ${path}`,
    doing: (path) => `writing ${path}`,
  },
  computer_read_file: {
    kind: "computer",
    status: "using_computer",
    subject: "path",
    title: (path) => `read ${path}`,
    doing: (path) => `reading ${path}`,
  },
  send_file: {
    kind: "computer",
    status: "using_computer",
    subject: "path",
    title: (path) => `sent ${path}`,
    doing: (path) => `sending ${path}`,
  },
  browser_read: {
    kind: "browser",
    status: "browsing",
    subject: "url",
    title: (url) => `read ${url}`,
    doing: (url) => `reading ${url}`,
  },
  screen_look: {
    kind: "browser",
    status: "using_computer",
    title: () => "took a look at the screen",
    doing: () => "looking at the screen",
  },
  screen_open: {
    kind: "browser",
    status: "using_computer",
    subject: ["target", "app"],
    title: (target) => `opened ${target}`,
    doing: (target) => `opening ${target}`,
  },
  screen_click: {
    kind: "browser",
    status: "using_computer",
    title: () => "clicked",
    doing: () => "clicking",
  },
  screen_type: {
    kind: "browser",
    status: "using_computer",
    subject: "text",
    title: (text) => `typed "${text}"`,
    doing: () => "typing on the screen",
  },
  screen_key: {
    kind: "browser",
    status: "using_computer",
    subject: "keys",
    title: (keys) => `pressed ${keys}`,
    doing: (keys) => `pressing ${keys}`,
  },
  screen_scroll: {
    kind: "browser",
    status: "using_computer",
    subject: "direction",
    title: (direction) => `scrolled ${direction}`,
    doing: (direction) => `scrolling ${direction}`,
  },
  screen_drag: {
    kind: "browser",
    status: "using_computer",
    title: () => "dragged something",
    doing: () => "dragging something",
  },
  ask_for_help: {
    kind: "other",
    status: "thinking",
    title: () => "asked for a hand",
    doing: () => "asking for a hand",
  },
  ask_for_login: {
    kind: "browser",
    status: "thinking",
    title: () => "asked for a login",
    doing: () => "asking for a login",
  },
  login_type: {
    kind: "browser",
    status: "using_computer",
    subject: "field",
    title: (field) => `typed the ${field.toLowerCase()}`,
    doing: () => "signing in",
  },
  login_list: {
    kind: "browser",
    status: "thinking",
    title: () => "checked its logins",
    doing: () => "checking its logins",
  },
  ask_first: {
    kind: "other",
    status: "thinking",
    title: () => "asked first",
    doing: () => "asking first",
  },
  ask_to_pay: {
    kind: "browser",
    status: "thinking",
    subject: "amount",
    title: (amount) => `asked to pay ${amount}`,
    doing: () => "checking out",
  },
  card_type: {
    kind: "browser",
    status: "using_computer",
    subject: "part",
    title: (part) => `entered the card ${part}`,
    doing: () => "checking out",
  },
  WebSearch: {
    kind: "web_search",
    status: "browsing",
    subject: "query",
    title: (query) => `searched the web for ${query}`,
    doing: (query) => `searching for ${query}`,
  },
  WebFetch: {
    kind: "web_fetch",
    status: "browsing",
    subject: "url",
    title: (url) => `read ${url}`,
    doing: (url) => `reading ${url}`,
  },
  remember: {
    kind: "memory",
    status: "remembering",
    subject: "text",
    title: (text) => `remembered that ${text}`,
    doing: () => "making a note",
  },
  recall: {
    kind: "memory",
    status: "remembering",
    subject: "query",
    title: (query) => `looked back for ${query}`,
    doing: () => "thinking back",
  },
  memory_list: {
    kind: "memory",
    status: "remembering",
    title: () => "went over its memories",
    doing: () => "thinking back",
  },
  forget: {
    kind: "memory",
    status: "remembering",
    title: () => "forgot something",
    doing: () => "letting something go",
  },
  routine_create: {
    kind: "routine",
    status: "thinking",
    subject: "title",
    title: (title) => `set up the routine ${title}`,
    doing: () => "setting up a routine",
  },
  routine_list: {
    kind: "routine",
    status: "thinking",
    title: () => "checked its routines",
    doing: () => "checking its routines",
  },
  routine_update: {
    kind: "routine",
    status: "thinking",
    title: () => "changed a routine",
    doing: () => "changing a routine",
  },
  routine_delete: {
    kind: "routine",
    status: "thinking",
    title: () => "removed a routine",
    doing: () => "removing a routine",
  },
  pea_create: {
    kind: "pea",
    status: "sprouting",
    subject: "name",
    title: (name) => `sprouted ${name || "a new pea"}`,
    doing: (name) => `sprouting ${name || "a new pea"}`,
  },
  pea_list: {
    kind: "pea",
    status: "thinking",
    title: () => "checked who is around",
    doing: () => "checking who is around",
  },
  pea_message: {
    kind: "pea",
    status: "thinking",
    subject: ["pea", "from"],
    title: (name) => `communicated with ${name}`,
    doing: (name) => `talking with ${name}`,
    failed: (name) => `tried to talk with ${name}`,
  },
  text_user: {
    kind: "other",
    status: "thinking",
    title: () => "sent a text",
    doing: () => "sending a text",
  },
  usage_report: {
    kind: "usage",
    status: "thinking",
    title: () => "checked the usage",
    doing: () => "checking the usage",
  },
  use_skill: {
    kind: "other",
    status: "thinking",
    subject: "name",
    title: (name) => `used its ${name} skill`,
    doing: () => "thinking",
  },
  react: {
    kind: "other",
    status: "thinking",
    subject: "emoji",
    title: (emoji) => `reacted ${emoji}`,
    doing: () => "reacting",
  },
}

/** "https://www.example.com/" as people say it: "example.com". */
function plainAddress(text: string) {
  return /^https?:\/\//i.test(text)
    ? text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")
    : text
}

function subjectOf(input: unknown, fields: string | string[] = []) {
  if (typeof input !== "object" || input === null) {
    return ""
  }
  for (const field of [fields].flat()) {
    const value: unknown = Object.getOwnPropertyDescriptor(input, field)?.value
    if (typeof value === "string") {
      return clip(plainAddress(oneLine(value)), SUBJECT_LENGTH)
    }
  }
  return ""
}

/** What a tool call looks like in the thread and in the presence line. */
export function describeTool(tool: string, input: unknown) {
  const found = DESCRIPTIONS[tool]
  if (!found) {
    return {
      tool,
      kind: "other" as const,
      status: "thinking" as const,
      title: `used ${tool}`,
      doing: `using ${tool}`,
      failed: null,
    }
  }
  const subject = subjectOf(input, found.subject)
  return {
    tool,
    kind: found.kind,
    status: found.status,
    title: found.title(subject),
    doing: found.doing(subject),
    failed: found.failed?.(subject) ?? null,
  }
}

/** The presence line of a pea that is answering another one. */
export function talkingWith(askedBy: string | null) {
  return askedBy === null
    ? null
    : describeTool(PEA_MESSAGE_TOOL, { from: askedBy }).doing
}
