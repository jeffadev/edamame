import type { RoutineSchedule } from "@edamame/shared/routines"
import { Cron } from "croner"

import { formatMoment, isTimezone } from "../../lib/time"

const MINUTE = 60_000
const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 1440
const CRON_FIELDS = 5
const WEEKDAYS = "1-5"
const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]
const NUMBER_PATTERN = /^\d+$/
const STEP_PATTERN = /^\*\/(\d+)$/

/** Why a schedule cannot work, or null when it can. */
export function scheduleProblem(schedule: RoutineSchedule, now: number) {
  if (schedule.kind === "once") {
    return schedule.at > now ? null : "That time has already passed"
  }
  if (schedule.kind === "interval") {
    return null
  }
  if (!isTimezone(schedule.timezone)) {
    return `Unknown timezone "${schedule.timezone}"`
  }
  if (schedule.cron.trim().split(/\s+/).length !== CRON_FIELDS) {
    return "A cron schedule needs exactly five fields"
  }
  try {
    return nextRun(schedule, now) === null
      ? "That cron schedule never fires"
      : null
  } catch {
    return `"${schedule.cron}" is not a valid cron schedule`
  }
}

/** The first run strictly after `after`, or null when there is none. */
export function nextRun(schedule: RoutineSchedule, after: number) {
  if (schedule.kind === "once") {
    return schedule.at > after ? schedule.at : null
  }
  if (schedule.kind === "interval") {
    return after + schedule.everyMinutes * MINUTE
  }
  const cron = new Cron(schedule.cron, { timezone: schedule.timezone })
  return cron.nextRun(new Date(after))?.getTime() ?? null
}

function clockTime(hour: number, minute: number) {
  const half = hour < 12 ? "AM" : "PM"
  return `${String(hour % 12 || 12)}:${String(minute).padStart(2, "0")} ${half}`
}

function dayPhrase(dayOfMonth: string, month: string, dayOfWeek: string) {
  if (month !== "*") {
    return null
  }
  if (dayOfMonth === "*") {
    if (dayOfWeek === "*") {
      return "Every day"
    }
    if (dayOfWeek === WEEKDAYS) {
      return "Every weekday"
    }
    const days = dayOfWeek.split(",")
    const names = days.map((day) => DAY_NAMES[Number(day)])
    return days.every((day) => NUMBER_PATTERN.test(day)) &&
      names.every((name) => name !== undefined)
      ? `Every ${names.join(", ")}`
      : null
  }
  return dayOfWeek === "*" && NUMBER_PATTERN.test(dayOfMonth)
    ? `Day ${dayOfMonth} of every month`
    : null
}

function describeCron(cron: string) {
  const [minute = "", hour = "", dayOfMonth = "", month = "", dayOfWeek = ""] =
    cron.trim().split(/\s+/)
  const days = dayPhrase(dayOfMonth, month, dayOfWeek)
  const everyDay = days === "Every day"
  const step = STEP_PATTERN.exec(minute)?.[1]
  if (everyDay && hour === "*" && step) {
    return `Every ${step} minutes`
  }
  if (!days || !NUMBER_PATTERN.test(minute)) {
    return `On the schedule "${cron}"`
  }
  if (everyDay && hour === "*") {
    return `Every hour at :${minute.padStart(2, "0")}`
  }
  const hours = hour.split(",")
  return hours.every((value) => NUMBER_PATTERN.test(value))
    ? `${days} at ${hours.map((value) => clockTime(Number(value), Number(minute))).join(", ")}`
    : `On the schedule "${cron}"`
}

function describeInterval(minutes: number) {
  for (const [size, unit] of [
    [MINUTES_PER_DAY, "day"],
    [MINUTES_PER_HOUR, "hour"],
  ] as const) {
    if (minutes % size === 0) {
      const count = minutes / size
      return count === 1 ? `Every ${unit}` : `Every ${String(count)} ${unit}s`
    }
  }
  return `Every ${String(minutes)} minutes`
}

/** "Every weekday at 8:00 AM" */
export function describeSchedule(
  schedule: RoutineSchedule,
  userTimezone: string,
) {
  if (schedule.kind === "interval") {
    return describeInterval(schedule.everyMinutes)
  }
  if (schedule.kind === "once") {
    return `Once, ${formatMoment(schedule.at, userTimezone)}`
  }
  const text = describeCron(schedule.cron)
  return schedule.timezone === userTimezone
    ? text
    : `${text} (${schedule.timezone})`
}
