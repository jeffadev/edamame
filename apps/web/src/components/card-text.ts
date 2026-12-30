const NUMBER_DIGITS_MAX = 19

/** "4242424242" as it is on the card: "4242 4242 42". */
export function spacedNumber(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, NUMBER_DIGITS_MAX)
  // Amex has its own grouping.
  const groups = /^3[47]/.test(digits)
    ? [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10)]
    : (digits.match(/.{1,4}/g) ?? [])
  return groups.filter(Boolean).join(" ")
}

/** Puts the slash in "1228", also when a browser fills in "12/2028". */
export function spacedExpiry(text: string, previous = "") {
  const digits = text.replace(/\D/g, "")
  const month = digits.slice(0, 2)
  const year = digits.length > 4 ? digits.slice(4, 6) : digits.slice(2, 4)
  // Taking the slash away must not put it straight back.
  const isErasing = text.length < previous.length
  const needsSlash = year !== "" || (month.length === 2 && !isErasing)
  return needsSlash ? `${month}/${year}` : month
}

export function parseExpiry(text: string) {
  const [, month, year] = /^(\d\d)\/(\d\d)$/.exec(text) ?? []
  const expMonth = Number(month)
  return year !== undefined && expMonth >= 1 && expMonth <= 12
    ? { expMonth, expYear: 2000 + Number(year) }
    : null
}

export function expiryText({
  expMonth,
  expYear,
}: {
  expMonth: number
  expYear: number
}) {
  return `${String(expMonth).padStart(2, "0")}/${String(expYear % 100).padStart(2, "0")}`
}
