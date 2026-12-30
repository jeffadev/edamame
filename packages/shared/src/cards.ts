import { z } from "zod"

/**
 * Payment cards the user saved, for peas to pay with. Like logins: the server
 * enters them on the screen, and the number never reaches a pea, a thread, an
 * event or a log. Nothing here carries one except `addCardInputSchema`, on its
 * way in.
 */

export const CARD_LABEL_MAX = 40
export const CARD_HOLDER_MAX = 80
export const CARD_POSTCODE_MAX = 12
const FALLBACK_BRAND = "Card"

const BRANDS: [name: string, pattern: RegExp][] = [
  ["Visa", /^4/],
  ["Mastercard", /^(5[1-5]|2(2[2-9]|[3-6]|7[01]|720))/],
  ["Amex", /^3[47]/],
  ["Discover", /^(6011|64[4-9]|65)/],
  ["Diners Club", /^3(0[0-5]|[689])/],
  ["JCB", /^35/],
  ["Maestro", /^(50|5[6-9]|6)/],
]

/** What a card is, from the start of its number. */
export function cardBrand(number: string) {
  const digits = cardDigits(number)
  return (
    BRANDS.find(([, pattern]) => pattern.test(digits))?.[0] ?? FALLBACK_BRAND
  )
}

export function cardDigits(number: string) {
  return number.replace(/[\s-]/g, "")
}

/** Right length and check digit: catches a typo, not a made-up card. */
export function isCardNumber(number: string) {
  const digits = cardDigits(number)
  if (!/^\d{12,19}$/.test(digits)) {
    return false
  }
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 === 1 ? 2 : 1)
    return total + (value > 9 ? value - 9 : value)
  }, 0)
  return sum % 10 === 0
}

/** Cards work until the end of the month on them. */
export function isCardExpired(
  { expMonth, expYear }: { expMonth: number; expYear: number },
  now = Date.now(),
) {
  return new Date(expYear, expMonth, 1).getTime() <= now
}

export const savedCardSchema = z.object({
  id: z.string(),
  /** What the user calls it. All a pea ever learns about it. */
  label: z.string(),
  brand: z.string(),
  last4: z.string(),
  expMonth: z.number(),
  expYear: z.number(),
  /** Off: peas may pay with it anywhere without asking. */
  asksFirst: z.boolean(),
  /** Hosts where peas may pay with it without asking. */
  sites: z.array(z.string()),
  createdAt: z.number(),
  updatedAt: z.number(),
  lastUsedAt: z.number().nullable(),
})
export type SavedCard = z.infer<typeof savedCardSchema>

const label = z.string().trim().max(CARD_LABEL_MAX)

export const addCardInputSchema = z.object({
  /** Empty: named after its brand. */
  label,
  number: z.string().max(40).refine(isCardNumber, "Not a card number"),
  holder: z.string().trim().min(1).max(CARD_HOLDER_MAX),
  expMonth: z.number().int().min(1).max(12),
  expYear: z.number().int().min(2000).max(2099),
  code: z.string().regex(/^\d{3,4}$/, "3 or 4 digits"),
  /** Some shops check the billing postcode. Empty when not given. */
  postcode: z.string().trim().max(CARD_POSTCODE_MAX),
})
export type AddCardInput = z.infer<typeof addCardInputSchema>

export const updateCardInputSchema = z
  .object({
    label: label.min(1),
    asksFirst: z.boolean(),
    /** Only takes sites away: one is added by allowing a purchase there. */
    sites: z.array(z.string().max(255)).max(500),
  })
  .partial()
export type UpdateCardInput = z.infer<typeof updateCardInputSchema>
