import { type Activity, peaExchange } from "@edamame/shared/thread"

import { plural } from "@/lib/format"

import { isPeaTalk, isScreenStep } from "./activity-steps"

type Category =
  | Exclude<Activity["kind"], "browser" | "web_fetch">
  | "screen"
  | "files"
  | "pages"

const MANY: Record<Category, (count: number) => string> = {
  computer: (count) => `ran ${plural(count, "command")}`,
  screen: () => "used the computer",
  files: (count) => `worked on ${plural(count, "file")}`,
  pages: (count) => `read ${plural(count, "page")}`,
  web_search: (count) =>
    count === 1
      ? "searched the web"
      : `searched the web ${plural(count, "time")}`,
  memory: (count) =>
    count === 1
      ? "checked its memory"
      : `used its memory ${plural(count, "time")}`,
  routine: (count) => `changed ${plural(count, "routine")}`,
  pea: () => "visited the other peas",
  usage: () => "checked its usage",
  other: (count) => `did ${plural(count, "thing")}`,
}

const FILE_TOOLS = ["computer_write_file", "computer_read_file"]
const CATEGORIES_NAMED = 2
const NAMES = new Intl.ListFormat("en-GB")

function categoryOf(activity: Activity): Category {
  if (isScreenStep(activity)) {
    return "screen"
  }
  if (FILE_TOOLS.includes(activity.tool)) {
    return "files"
  }
  const { kind } = activity
  return kind === "browser" || kind === "web_fetch" ? "pages" : kind
}

function namesIn(activities: Activity[]) {
  const names = activities.flatMap(
    (activity) => peaExchange(activity)?.with ?? [],
  )
  return [...new Set(names)]
}

/** Which peas it talked to: always said by name, never just counted. */
function peaTalk(activities: Activity[]) {
  const talks = activities.filter(isPeaTalk)
  // The pea that was asked got the message, whatever came of the answer.
  const reached = namesIn(
    talks.filter(
      (talk) => talk.status !== "error" || !peaExchange(talk)?.isAsker,
    ),
  )
  const missed = namesIn(talks).filter((name) => !reached.includes(name))
  return [
    ...(reached.length ? [`communicated with ${NAMES.format(reached)}`] : []),
    ...(missed.length ? [`tried to talk with ${NAMES.format(missed)}`] : []),
  ]
}

/** One quiet line for a run of tool calls. */
export function activitiesTitle(activities: Activity[]) {
  const running = activities.findLast((item) => item.status === "running")
  if (running) {
    const talk = peaExchange(running)
    return talk ? `talking with ${talk.with}` : running.title
  }
  const [only] = activities
  if (activities.length === 1 && only && !isScreenStep(only)) {
    return only.title
  }
  const counts = new Map<Category, number>()
  const talk = peaTalk(activities)
  for (const activity of activities.filter((item) => !isPeaTalk(item))) {
    const category = categoryOf(activity)
    counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  const categories = [...counts]
  const places = Math.max(1, CATEGORIES_NAMED - talk.length)
  const named = [
    ...talk,
    ...categories
      .slice(0, places)
      .map(([category, count]) => MANY[category](count)),
  ]
  const rest = categories
    .slice(places)
    .reduce((sum, [, count]) => sum + count, 0)
  const all = rest > 0 ? [...named, `${String(rest)} more`] : named
  const last = all.pop() ?? ""
  // "communicated with Senna and Otis and ran …" would read as one list.
  const joint = all.some((part) => part.includes(" and ")) ? ", and " : " and "
  return all.length ? all.join(", ") + joint + last : last
}

export interface TitlePart {
  text: string
  isCode: boolean
}

/** Titles carry `code` in backticks: split them so it can be set in mono. */
export function titleParts(title: string): TitlePart[] {
  return title
    .split("`")
    .map((text, index) => ({ text, isCode: index % 2 === 1 }))
    .filter((part) => part.text !== "")
}

/** A bare command reads better than JSON around a command. */
export function inputText(input: unknown) {
  if (input === null || input === undefined) {
    return ""
  }
  if (typeof input === "string") {
    return input
  }
  if (typeof input === "object") {
    const values = Object.entries(input)
    const [first] = values
    if (!first) {
      return ""
    }
    if (values.length === 1 && typeof first[1] === "string") {
      return first[1]
    }
    if (values.every(([, value]) => typeof value !== "object")) {
      return values
        .map(([name, value]) => `${name}: ${String(value)}`)
        .join("\n")
    }
  }
  return JSON.stringify(input, null, 2)
}
