const COMPACT = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const MONEY = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})
const SMALLEST_SHOWN_USD = 0.01
const UNITS = ["B", "KB", "MB", "GB"] as const
const UNIT_STEP = 1024

export function compactNumber(value: number) {
  return COMPACT.format(value)
}

/** Always show this next to the word "estimate" or "est." */
export function estimatedCost(usd: number) {
  if (usd > 0 && usd < SMALLEST_SHOWN_USD) {
    return "under $0.01"
  }
  return MONEY.format(usd)
}

export function fileSize(bytes: number) {
  let value = bytes
  let unit = 0
  while (value >= UNIT_STEP && unit < UNITS.length - 1) {
    value /= UNIT_STEP
    unit += 1
  }
  const digits = value >= 10 || unit === 0 ? 0 : 1
  return `${value.toFixed(digits)} ${UNITS[unit] ?? "B"}`
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${String(count)} ${count === 1 ? one : many}`
}
