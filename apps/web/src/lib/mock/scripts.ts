import type { PeaStatus } from "@edamame/shared/peas"
import type { Activity, Reaction } from "@edamame/shared/thread"

import { filmsPicture, seatsPicture, timesPicture } from "./mock-desktop"

export interface ToolStep {
  type: "tool"
  status: PeaStatus
  detail: string
  kind: Activity["kind"]
  tool: string
  title: string
  input: Record<string, unknown>
  output: string
  ms: number
  /** What the screen looked like after. */
  imageUrl?: string
}

export type Step =
  | { type: "say"; text: string }
  | { type: "react"; emoji: Reaction["emoji"] }
  | ToolStep

function say(text: string): Step {
  return { type: "say", text }
}

function run(command: string, output: string, ms = 2200): ToolStep {
  return {
    type: "tool",
    status: "using_computer",
    detail: `running ${command}`,
    kind: "computer",
    tool: "computer_exec",
    title: `ran \`${command}\``,
    input: { command },
    output,
    ms,
  }
}

function onScreen(
  fields: Pick<ToolStep, "tool" | "detail" | "title" | "input"> & {
    output: string
    imageUrl: string
  },
): ToolStep {
  return {
    type: "tool",
    status: "using_computer",
    kind: "computer",
    ms: 1900,
    ...fields,
  }
}

const SCANS_SCRIPT: Step[] = [
  say("on it"),
  run("ls ~/scans", "scan_001.pdf\nscan_002.pdf\nscan_003.pdf\nscan_004.pdf"),
  run(
    "python3 rename.py ~/scans",
    "scan_001.pdf -> 2026-11-02.pdf\nscan_002.pdf -> 2026-11-09.pdf\nscan_003.pdf -> 2026-11-23.pdf\nscan_004.pdf -> 2026-12-01.pdf",
    2800,
  ),
  say(
    "all four go by date now, oldest is from *November 2*\n\nthe last one is a dentist letter, by the way. it says “overdue” and so do I",
  ),
]

const SEATS_SCRIPT: Step[] = [
  onScreen({
    tool: "screen_open",
    detail: "opening regalpea.example",
    title: "opened regalpea.example",
    input: { url: "https://regalpea.example" },
    output: "Three films on tonight.",
    imageUrl: filmsPicture(),
  }),
  onScreen({
    tool: "screen_click",
    detail: "picking the 19:40",
    title: "picked Frost Warning at 19:40",
    input: { x: 725, y: 370 },
    output: "Clicked.",
    imageUrl: timesPicture(),
  }),
  onScreen({
    tool: "screen_click",
    detail: "choosing seats",
    title: "chose seats F1 and F2",
    input: { x: 189, y: 489 },
    output: "2 seats held for 10 minutes.",
    imageUrl: seatsPicture(),
  }),
  say(
    "two for *Frost Warning* at **19:40**, row F, on the aisle\n\nthey’re held for ten minutes. paying is your department",
  ),
]

const WEB_SCRIPT: Step[] = [
  {
    type: "tool",
    status: "browsing",
    detail: "searching the web",
    kind: "web_search",
    tool: "WebSearch",
    title: "searched the web for weather this weekend",
    input: { query: "weather this weekend" },
    output: "Saturday: sun, 11°C. Sunday: showers by noon, 9°C.",
    ms: 2400,
  },
  say(
    "Saturday’s the one. Sun and 11°, which counts as summer now\n\nSunday goes soggy around noon, so plan soup",
  ),
]

const REMEMBER_SCRIPT: Step[] = [
  {
    type: "tool",
    status: "remembering",
    detail: "remembering",
    kind: "memory",
    tool: "remember",
    title: "remembered that for later",
    input: { kind: "fact" },
    output: "Saved.",
    ms: 1300,
  },
  { type: "react", emoji: "🫛" },
  say("got it. that one’s staying with me"),
]

const ASK_OTIS_SCRIPT: Step[] = [
  {
    type: "tool",
    status: "thinking",
    detail: "talking with Otis",
    kind: "pea",
    tool: "pea_message",
    title: "communicated with Otis",
    input: {
      pea: "Otis",
      message:
        "Sam wants to know whether an OM-1n for $140 is a fair price. Body only, light meter tested. A yes or no and one reason, please.",
    },
    output:
      "Yes. Tested meters go for $160 and up, and this shop takes returns.",
    ms: 3200,
  },
  say("go for it. tested ones usually cost more, and you can send it back"),
]

const CARRY_ON_SCRIPT: Step[] = [
  say("that did it, thank you"),
  run("git push", "main -> main", 1800),
  say(
    "it’s up. private, just the two of us\n\nI signed the commit with your name so *you* get the blame",
  ),
]

const CHATTER: Step[][] = [
  [
    say(
      "hmm ok let me think about that for a second\n\nhonestly? I’d go with the first one. you sounded happier when you said it\n\nand if it’s a disaster we can blame the basil",
    ),
  ],
  [
    { type: "react", emoji: "😂" },
    say("you can’t just say that to a legume\n\ntell me everything"),
  ],
  [
    say(
      "fair\n\nhere’s what I’d do:\n\n1. a short walk\n2. tea\n3. the scary email, but only the *first line* of it\n\nthe rest usually writes itself",
    ),
  ],
]

const TOPICS: [RegExp, Step[]][] = [
  [/\b(ask otis|camera)\b/i, ASK_OTIS_SCRIPT],
  [/\b(carry on|signed in|all yours)\b/i, CARRY_ON_SCRIPT],
  [/\b(scans?|rename|files?|script)\b/i, SCANS_SCRIPT],
  [/\b(tickets?|seats?|film|movie|cinema)\b/i, SEATS_SCRIPT],
  [/\b(weather|weekend|search|web|news|look up)\b/i, WEB_SCRIPT],
  [/\b(remember|don['’]t forget|note)\b/i, REMEMBER_SCRIPT],
]

let chatterIndex = 0

/** A reply that vaguely suits what you said. */
export function replyTo(text: string): Step[] {
  const topic = TOPICS.find(([pattern]) => pattern.test(text))
  if (topic) {
    return topic[1]
  }
  const steps = CHATTER[chatterIndex % CHATTER.length] ?? []
  chatterIndex += 1
  return steps
}

export function helloFrom(name: string): Step[] {
  return [
    say(
      `hi! I’m ${name}\n\nI’m about four seconds old, so go easy on me\n\nwhat are we up to?`,
    ),
  ]
}

export const ROUTINE_STEPS: Step[] = [
  say("just checking in, as scheduled\n\nall quiet. the good kind"),
]
