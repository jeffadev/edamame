import type { DetailsInput } from "@edamame/shared/details"

/** Shorter ones are in half the words of a page. */
const HIDDEN_TEXT_MIN = 5
const US_PHONE_PATTERN = /^1?(\d{3})(\d{3})(\d{4})$/

/** A phone number the ways a page may write it back. */
function phoneTexts(phone: string) {
  const digits = phone.replace(/\D/g, "")
  const [, area, middle, end] = US_PHONE_PATTERN.exec(digits) ?? []
  const american =
    area && middle && end
      ? [
          `(${area}) ${middle}-${end}`,
          `${area}-${middle}-${end}`,
          `${area} ${middle} ${end}`,
          `${area}.${middle}.${end}`,
          `${area}${middle}${end}`,
        ]
      : []
  return [phone, digits, ...american]
}

/**
 * What a picture must not show on a site these were filled in on. City, region
 * and country may show, and so may a first name alone: peas know those.
 */
export function privateTexts(values: DetailsInput) {
  const { firstName, lastName, email, phone, street, street2, postcode } =
    values
  const texts = [
    ...(lastName
      ? [`${firstName} ${lastName}`, `${lastName}, ${firstName}`]
      : []),
    email,
    ...phoneTexts(phone),
    street,
    street2,
    postcode,
    postcode.replace(/\s/g, ""),
  ]
  return [...new Set(texts)].filter((text) => text.length >= HIDDEN_TEXT_MIN)
}
