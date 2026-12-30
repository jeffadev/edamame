const MINUTE = 60_000
const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
const NOTABLE_GAP = 3 * HOUR

type Parts = Partial<Record<Intl.DateTimeFormatPartTypes, string>>

function parts(
  at: number,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Parts {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, ...options })
  return Object.fromEntries(
    format.formatToParts(at).map((part) => [part.type, part.value]),
  )
}

export function isTimezone(name: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name })
    return true
  } catch {
    return false
  }
}

/** "Wed 30 Dec 2026, 4:12 PM EST" */
export function formatMoment(at: number, timeZone: string) {
  const p = parts(at, timeZone, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  })
  return `${p.weekday ?? ""} ${p.day ?? ""} ${p.month ?? ""} ${p.year ?? ""}, ${p.hour ?? ""}:${p.minute ?? ""} ${p.dayPeriod ?? ""} ${p.timeZoneName ?? ""}`
}

function plural(count: number, unit: string) {
  return `${String(count)} ${unit}${count === 1 ? "" : "s"}`
}

/** A human gap ("3 days"), or null when it is too short to mention. */
export function formatGap(ms: number) {
  if (ms < NOTABLE_GAP) {
    return null
  }
  return ms < 2 * DAY
    ? plural(Math.round(ms / HOUR), "hour")
    : plural(Math.round(ms / DAY), "day")
}

/** Local calendar date, "2026-12-30". */
export function localDate(at: number, timeZone: string) {
  const p = parts(at, timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return `${p.year ?? ""}-${p.month ?? ""}-${p.day ?? ""}`
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)
}

function offsetAt(at: number, timeZone: string) {
  const p = parts(at, timeZone, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  })
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second),
  )
  return asUtc - Math.floor(at / 1000) * 1000
}

/** The instant a local calendar date begins in a timezone. */
export function startOfDate(date: string, timeZone: string) {
  const utcMidnight = Date.parse(date)
  const guess = utcMidnight - offsetAt(utcMidnight, timeZone)
  return utcMidnight - offsetAt(guess, timeZone)
}
