import type { Pea } from "@edamame/shared/peas"
import type { Activity } from "@edamame/shared/thread"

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

/** What each tool of a pea looks like to the user, by its name. */
export const DESCRIPTIONS: Record<string, Description> = {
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
  show_finds: {
    kind: "browser",
    status: "using_computer",
    title: () => "picked out what to show",
    doing: () => "getting the pictures",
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
  details_list: {
    kind: "other",
    status: "thinking",
    title: () => "checked which details you saved",
    doing: () => "checking your details",
  },
  fill_details: {
    kind: "browser",
    status: "using_computer",
    title: () => "filled in your details",
    doing: () => "filling in your details",
  },
  details_type: {
    kind: "browser",
    status: "using_computer",
    subject: "part",
    title: (part) => `filled in your ${part}`,
    doing: () => "filling in your details",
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
  pea_update: {
    kind: "pea",
    status: "thinking",
    subject: "pea",
    title: (name) => `edited ${name ? `${name}'s` : "a"} contact card`,
    doing: (name) => `editing ${name ? `${name}'s` : "a"} contact card`,
    failed: (name) => `tried to edit ${name ? `${name}'s` : "a"} contact card`,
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
