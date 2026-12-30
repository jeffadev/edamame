import {
  ROUTINE_MIN_INTERVAL_MINUTES,
  type RoutineSchedule,
} from "@edamame/shared/routines"

export const REPEATS = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Once a week" },
  { value: "interval", label: "Every so often" },
  { value: "once", label: "Just once" },
  { value: "cron", label: "Custom (cron)" },
] as const
export type Repeat = (typeof REPEATS)[number]["value"]

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

/** What the routine form shows: friendlier than a raw schedule. */
export interface ScheduleForm {
  repeat: Repeat
  /** "HH:MM" */
  time: string
  /** 0 is Sunday, as in cron. */
  weekday: number
  everyMinutes: number
  /** "YYYY-MM-DDTHH:MM" in this device's timezone. */
  onceAt: string
  cron: string
}

const SIMPLE_CRON_PATTERN = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/
const HOUR_MS = 3_600_000
const WEEKDAY_RANGE = "1-5"

function pad(value: number) {
  return String(value).padStart(2, "0")
}

export function toLocalInput(at: number) {
  const date = new Date(at)
  const day = [
    String(date.getFullYear()),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-")
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function defaultScheduleForm(now: number): ScheduleForm {
  return {
    repeat: "daily",
    time: "08:00",
    weekday: 1,
    everyMinutes: 60,
    onceAt: toLocalInput(now + HOUR_MS),
    cron: "0 8 * * *",
  }
}

export function toScheduleForm(
  schedule: RoutineSchedule,
  now: number,
): ScheduleForm {
  const form = defaultScheduleForm(now)
  if (schedule.kind === "interval") {
    return {
      ...form,
      repeat: "interval",
      everyMinutes: schedule.everyMinutes,
    }
  }
  if (schedule.kind === "once") {
    return { ...form, repeat: "once", onceAt: toLocalInput(schedule.at) }
  }
  const simple = SIMPLE_CRON_PATTERN.exec(schedule.cron)
  if (!simple) {
    return { ...form, repeat: "cron", cron: schedule.cron }
  }
  const [, minute, hour, day] = simple
  const time = `${pad(Number(hour))}:${pad(Number(minute))}`
  const shared = { ...form, cron: schedule.cron, time }
  if (day === "*") {
    return { ...shared, repeat: "daily" }
  }
  return day === WEEKDAY_RANGE
    ? { ...shared, repeat: "weekdays" }
    : { ...shared, repeat: "weekly", weekday: Number(day) }
}

/** Null when something's missing, such as an emptied time field. */
export function toSchedule(
  form: ScheduleForm,
  timezone: string,
): RoutineSchedule | null {
  if (form.repeat === "interval") {
    return form.everyMinutes >= ROUTINE_MIN_INTERVAL_MINUTES
      ? { kind: "interval", everyMinutes: Math.round(form.everyMinutes) }
      : null
  }
  if (form.repeat === "once") {
    const at = new Date(form.onceAt).getTime()
    return Number.isNaN(at) ? null : { kind: "once", at }
  }
  if (form.repeat === "cron") {
    const cron = form.cron.trim()
    return cron === "" ? null : { kind: "cron", cron, timezone }
  }
  const [hour, minute] = form.time.split(":").map(Number)
  if (hour === undefined || minute === undefined || Number.isNaN(hour)) {
    return null
  }
  const days = {
    daily: "*",
    weekdays: WEEKDAY_RANGE,
    weekly: String(form.weekday),
  }
  const cron = `${String(minute)} ${String(hour)} * * ${days[form.repeat]}`
  return { kind: "cron", cron, timezone }
}
