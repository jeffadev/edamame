import type { ThreadItem } from "@edamame/shared/thread"
import { describe, expect, it } from "vitest"

import { activity, message, NOON, peaTalk } from "@/test/fixtures"

import { groupSteps } from "./activity-steps"
import { activitiesTitle } from "./activity-text"
import { buildThreadRows, TIME_BREAK_MS } from "./thread-rows"

const DAY_MS = 86_400_000

/** One short code per row, so whole threads fit on a line. */
function sketch(items: ThreadItem[]) {
  return buildThreadRows(items).map((row) => {
    switch (row.type) {
      case "bubble": {
        const tail = row.isLast ? "~" : ""
        return `${row.message.role}${tail}${row.isDelivered ? " delivered" : ""}`
      }
      case "activities":
        return `activities ${String(row.activities.length)}`
      default:
        return row.type
    }
  })
}

function you(seq: number, at = NOON + seq * 1000) {
  return message(seq, { role: "user", createdAt: at })
}

describe("bubble groups", () => {
  it("gives only the last bubble of a group a tail", () => {
    expect(
      sketch([message(1), message(2), you(3), you(4), message(5)]),
    ).toEqual(["time", "pea", "pea~", "user", "user~ delivered", "pea~"])
  })

  it("splits a group around tool calls and notes", () => {
    const note = message(4, { role: "system", noteKind: "info" })
    expect(
      sketch([message(1), activity(2), message(3), note, message(5)]),
    ).toEqual(["time", "pea~", "activities 1", "pea~", "note", "pea~"])
  })

  it("shows finds that came without words or pictures", () => {
    const find = { title: "Joggers", url: "https://shop.example", price: null }
    const finds = [{ ...find, note: null, imageUrl: null }]
    const rows = buildThreadRows([message(1, { text: "", finds })])
    expect(rows.at(-1)).toMatchObject({ type: "bubble", message: { finds } })
  })

  it("leaves out a reply with no words yet", () => {
    const blank = message(3, { text: "", status: "streaming" })
    expect(sketch([activity(1), blank, activity(4)])).toEqual([
      "time",
      "activities 2",
    ])
  })
})

describe("date lines", () => {
  it("adds one after an hour's pause, and splits the group", () => {
    const later = message(2, { createdAt: NOON + TIME_BREAK_MS + 1000 })
    const first = message(1, { createdAt: NOON })
    expect(sketch([first, later])).toEqual(["time", "pea~", "time", "pea~"])
  })

  it("adds one across midnight, however short the pause", () => {
    const midnight = new Date(NOON + DAY_MS).setHours(0, 0, 0, 0)
    expect(sketch([you(1, midnight - 1000), you(2, midnight + 1000)])).toEqual([
      "time",
      "user~",
      "time",
      "user~ delivered",
    ])
  })

  it("stays quiet during a normal back and forth", () => {
    expect(sketch([you(1), message(2), you(3)])).toHaveLength(4)
  })
})

describe("activities", () => {
  it("folds a run of tool calls into one row", () => {
    const rows = sketch([activity(1), activity(2), activity(3), message(4)])
    expect(rows).toEqual(["time", "activities 3", "pea~"])
  })

  it("sums them up in one line", () => {
    const run = activity(1).activity
    const search = activity(2, { kind: "web_search" }).activity
    expect(activitiesTitle([run])).toBe("ran `ls`")
    expect(activitiesTitle([run, run, run])).toBe("ran 3 commands")
    expect(activitiesTitle([run, search])).toBe(
      "ran 1 command and searched the web",
    )
  })

  it("counts pages however they were read, and never counts screen steps", () => {
    const page = activity(1, { kind: "browser", tool: "browser_read" }).activity
    const fetched = activity(2, {
      kind: "web_fetch",
      tool: "WebFetch",
    }).activity
    const click = activity(3, { tool: "screen_click" }).activity
    const file = activity(4, { tool: "computer_write_file" }).activity
    expect(activitiesTitle([page, fetched])).toBe("read 2 pages")
    expect(activitiesTitle([click])).toBe("used the computer")
    expect(activitiesTitle([click, click, page])).toBe(
      "used the computer and read 1 page",
    )
    expect(activitiesTitle([click, file, page, fetched])).toBe(
      "used the computer, worked on 1 file and 2 more",
    )
  })

  it("always names the peas it talked to", () => {
    const run = activity(1).activity
    const search = activity(2, { kind: "web_search" }).activity
    const list = activity(3, { kind: "pea", tool: "pea_list" }).activity
    const senna = peaTalk(4, "Senna").activity
    const otis = peaTalk(5, "Otis").activity
    const noor = peaTalk(6, "Noor", { status: "error" }).activity
    const title = (...items: (typeof run)[]) => activitiesTitle(items)
    expect(title(senna)).toBe("communicated with Senna")
    expect(title(senna, senna)).toBe("communicated with Senna")
    expect(title(senna, otis)).toBe("communicated with Senna and Otis")
    expect(title(run, senna)).toBe("communicated with Senna and ran 1 command")
    expect(title(run, senna, otis)).toBe(
      "communicated with Senna and Otis, and ran 1 command",
    )
    expect(title(run, search, list, senna)).toBe(
      "communicated with Senna, ran 1 command and 2 more",
    )
    expect(title(list, list)).toBe("visited the other peas")
    expect(title(noor, noor)).toBe("tried to talk with Noor")
    expect(title(senna, noor)).toBe(
      "communicated with Senna and tried to talk with Noor",
    )
  })

  it("names the pea that asked, also when it got no answer", () => {
    const run = activity(1).activity
    const from = { isAsker: false, status: "error" } as const
    const asked = peaTalk(2, "Mabel", from).activity
    expect(activitiesTitle([asked, run])).toBe(
      "communicated with Mabel and ran 1 command",
    )
  })

  it("says who it is talking with meanwhile", () => {
    const talk = peaTalk(1, "Senna", { status: "running" }).activity
    expect(activitiesTitle([talk])).toBe("talking with Senna")
  })

  it("puts screen steps in a row side by side", () => {
    const run = activity(1).activity
    const look = activity(2, { tool: "screen_look" }).activity
    const click = activity(3, { tool: "screen_click" }).activity
    expect(groupSteps([run, run, look, click, run, look])).toEqual([
      [run],
      [run],
      [look, click],
      [run],
      [look],
    ])
  })
})

describe("asking for something", () => {
  it.each(["needs_help", "needs_login"] as const)(
    "stands out until the user writes back: %s",
    (noteKind) => {
      const help = message(2, { role: "system", noteKind })
      const answered = (items: ThreadItem[]) =>
        buildThreadRows(items).flatMap((row) =>
          row.type === "note" ? [row.isAnswered] : [],
        )
      expect(answered([you(1), help])).toEqual([false])
      expect(answered([you(1), help, you(3)])).toEqual([true])
    },
  )
})

describe("outgoing messages", () => {
  const entry = {
    localId: 1,
    afterSeq: 1,
    text: "hi",
    attachments: [],
    createdAt: NOON + 5000,
    status: "sending" as const,
  }

  it("shows them last, joined to the group, and not yet delivered", () => {
    const rows = buildThreadRows([you(1)], [entry], "pea-1")
    const bubbles = rows.filter((row) => row.type === "bubble")
    expect(bubbles.map((row) => [row.isLast, row.isDelivered])).toEqual([
      [false, false],
      [true, false],
    ])
  })

  it("keeps failures in order before the first confirmed message", () => {
    const first = { ...entry, status: "failed" as const, afterSeq: 0 }
    const second = { ...first, localId: 2 }
    const rows = buildThreadRows([you(7)], [first, second])
    const bubbles = rows.filter((row) => row.type === "bubble")
    expect(bubbles.map((row) => row.key)).toEqual(["local-1", "local-2", "m7"])
    expect(bubbles[1]).toMatchObject({ seq: null, isLast: true })
    expect(bubbles[2]).toMatchObject({ isFirst: true, isDelivered: true })
  })

  it("splits activities around an unsent message even across a gap in history", () => {
    const failed = { ...entry, status: "failed" as const, afterSeq: 3 }
    const rows = buildThreadRows([activity(2), activity(5)], [failed])
    expect(rows.map((row) => row.key)).toEqual([
      "time-a2",
      "a2",
      "local-1",
      "a5",
    ])
  })
})
