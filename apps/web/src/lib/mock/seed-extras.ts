import type { ComputerStatus } from "@edamame/shared/computer"
import type { Memory, SegmentSummary } from "@edamame/shared/memories"
import type { Routine } from "@edamame/shared/routines"

import { DAY, HOUR } from "./seed-peas"

const MEGABYTE = 1024 * 1024

export function seedComputer(now: number): ComputerStatus {
  return {
    state: "running",
    detail: null,
    runtime: null,
    image: null,
    startedAt: now - 3 * DAY - 4 * HOUR,
    memoryBytes: 312 * MEGABYTE,
    memoryLimitBytes: 1024 * MEGABYTE,
    cpuPercent: 9,
    screen: { width: 1280, height: 800 },
    screenUserPeaIds: [],
    screenUserPeaId: null,
  }
}

/** The next time the clock strikes `hour`. */
function nextAt(hour: number, now: number) {
  const today = new Date(now).setHours(hour, 0, 0, 0)
  return today > now ? today : today + DAY
}

export function seedRoutines(now: number): Routine[] {
  const timezone = "Europe/London"
  return [
    {
      id: "routine-briefing",
      peaId: "pea-kofi",
      title: "Morning briefing",
      prompt: "Weather, anything on the calendar, and one good story. Short.",
      schedule: { kind: "cron", cron: "0 8 * * *", timezone },
      scheduleText: "Every day at 8:00 AM",
      enabled: true,
      createdBy: "user",
      lastRunAt: now - 26 * HOUR,
      lastStatus: "ok",
      nextRunAt: nextAt(8, now),
      runCount: 25,
      createdAt: now - 25 * DAY,
    },
    {
      id: "routine-camera",
      peaId: "pea-otis",
      title: "Camera watch",
      prompt:
        "Check the usual shops for an OM-1 under $150. Silent if nothing.",
      schedule: { kind: "interval", everyMinutes: 360 },
      scheduleText: "Every 6 hours",
      enabled: true,
      createdBy: "pea",
      lastRunAt: now - 7 * HOUR,
      lastStatus: "silent",
      nextRunAt: now + 5 * HOUR,
      runCount: 61,
      createdAt: now - 17 * DAY,
    },
    {
      id: "routine-frost",
      peaId: "pea-mabel",
      title: "Frost check",
      prompt: "If tonight drops under 5°C, tell me to cover the tomatoes.",
      schedule: { kind: "cron", cron: "0 18 * * *", timezone },
      scheduleText: "Every day at 6:00 PM",
      enabled: true,
      createdBy: "pea",
      lastRunAt: now - 5 * HOUR,
      lastStatus: "ok",
      nextRunAt: nextAt(18, now),
      runCount: 11,
      createdAt: now - 11 * DAY,
    },
    {
      id: "routine-sunday",
      peaId: "pea-mabel",
      title: "Sunday catch-up",
      prompt: "Ask how the week went. One question, not five.",
      schedule: { kind: "cron", cron: "0 17 * * 0", timezone },
      scheduleText: "Every Sunday at 5:00 PM",
      enabled: false,
      createdBy: "user",
      lastRunAt: null,
      lastStatus: null,
      nextRunAt: null,
      runCount: 0,
      createdAt: now - 4 * DAY,
    },
  ]
}

const MEMORY_SEEDS: Pick<Memory, "text" | "kind" | "pinned" | "source">[] = [
  {
    text: "Wants to be nagged when it drops below 5°C overnight",
    kind: "preference",
    pinned: true,
    source: "pea",
  },
  {
    text: "Four tomato plants went into the garden bed",
    kind: "fact",
    pinned: false,
    source: "pea",
  },
  {
    text: "Sister is called Ada, lives in Leeds, birthday in March",
    kind: "person",
    pinned: false,
    source: "auto",
  },
  {
    text: "Building a crooked but beloved bookshelf",
    kind: "project",
    pinned: false,
    source: "auto",
  },
  {
    text: "Tea, never coffee after noon",
    kind: "preference",
    pinned: false,
    source: "user",
  },
]

export function seedMemories(now: number): Memory[] {
  return MEMORY_SEEDS.map((seed, index) => ({
    ...seed,
    id: `memory-${String(index)}`,
    peaId: "pea-mabel",
    createdAt: now - (index + 1) * 2 * DAY,
    updatedAt: now - (index + 1) * 2 * DAY,
  }))
}

export const MABEL_DIGEST =
  "You met in November, over a windowsill of leggy tomato seedlings. Most chats are about the garden, the slow bookshelf project and getting to bed on time. There’s a running joke that the basil is dramatic.\n\nBig moments: the shelf went up (crooked, defended), Otis was sprouted to hunt for a film camera, and the frost check became a routine after one lost plant."

export function seedSummaries(now: number): SegmentSummary[] {
  return [
    {
      id: "summary-1",
      text: "Planned the garden bed, lost two seedlings, agreed on the 5°C rule. Tone: teasing, fond.",
      fromAt: now - 14 * DAY,
      toAt: now - 6 * DAY,
    },
  ]
}
