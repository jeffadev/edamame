const DAY_MS = 86_400_000
const WEEK_DAYS = 7

const TIME = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
})
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "long" })
const SHORT_DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "short" })
const LONG_DATE = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
})
const FULL_DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

function startOfDay(at: number) {
  return new Date(at).setHours(0, 0, 0, 0)
}

/** Whole calendar days before `now`: 0 is today, 1 yesterday. */
export function daysAgo(at: number, now: number) {
  return Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS)
}

export function clockTime(at: number) {
  return TIME.format(at)
}

export function fullDate(at: number) {
  return FULL_DATE.format(at)
}

/** Right-hand side of a list row: "4:12 PM", "Yesterday", "Monday", "12/3/26". */
export function listTime(at: number, now = Date.now()) {
  const days = daysAgo(at, now)
  if (days <= 0) {
    return clockTime(at)
  }
  if (days === 1) {
    return "Yesterday"
  }
  return days < WEEK_DAYS ? WEEKDAY.format(at) : SHORT_DATE.format(at)
}

/** The bold half of a thread's date line: "Today", "Monday", "Tue, Dec 3". */
export function dayLabel(at: number, now = Date.now()) {
  const days = daysAgo(at, now)
  if (days <= 0) {
    return "Today"
  }
  if (days === 1) {
    return "Yesterday"
  }
  if (days < WEEK_DAYS) {
    return WEEKDAY.format(at)
  }
  const isThisYear = new Date(at).getFullYear() === new Date(now).getFullYear()
  return isThisYear ? LONG_DATE.format(at) : FULL_DATE.format(at)
}

/** "Today, 4:12 PM" for either side of now. */
export function momentText(at: number, now = Date.now()) {
  const days = daysAgo(at, now)
  if (days === -1) {
    return `Tomorrow, ${clockTime(at)}`
  }
  if (days < -1) {
    return `${LONG_DATE.format(at)}, ${clockTime(at)}`
  }
  return `${dayLabel(at, now)}, ${clockTime(at)}`
}

export function durationText(ms: number) {
  if (ms < 1000) {
    return `${String(Math.round(ms))} ms`
  }
  const seconds = ms / 1000
  if (seconds < 60) {
    return `${seconds.toFixed(1)} s`
  }
  return `${String(Math.floor(seconds / 60))}m ${String(Math.round(seconds % 60))}s`
}
