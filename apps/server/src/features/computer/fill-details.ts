import { countryName, type DetailsInput } from "@edamame/shared/details"
import { z } from "zod"

import { readLoginFieldAnswer, runLoginField } from "./login-field"
import type { RuntimeName } from "./runtime"

const TIMEOUT_MS = 60_000

const filledSchema = z.object({
  ok: z.literal(true),
  /** Which parts went in, in words. */
  filled: z.array(z.string()),
  /** What the page calls the boxes it wants and that are empty. */
  left: z.array(z.string()),
})

export interface DetailsEntry {
  site: string
  details: DetailsInput
}

/** Other names shops have for a country in their lists. */
const COUNTRY_ALIASES: Record<string, string[]> = {
  US: ["USA", "United States of America", "U.S.A."],
  GB: ["UK", "Great Britain", "United Kingdom (UK)", "GBR"],
  NL: ["The Netherlands", "Holland"],
  CZ: ["Czech Republic"],
  KR: ["Korea, Republic of", "Korea"],
}

function valuesOf(details: DetailsInput) {
  const { firstName, lastName, email, phone, street, street2 } = details
  const { postcode, city, region, country } = details
  return {
    ...{ firstName, lastName, email, phone, street, street2 },
    ...{ postcode, city, region },
    fullName: `${firstName} ${lastName}`.trim(),
    country: countryName(country),
    /** Any of these picks it from a list. */
    countries: country
      ? [country, countryName(country), ...(COUNTRY_ALIASES[country] ?? [])]
      : [],
  }
}

/** Fills the form on the pea's page, if that is of this site. */
export async function fillDetailsForm(
  runtime: RuntimeName,
  peaId: string,
  { site, details }: DetailsEntry,
) {
  const request = { do: "fill", site, values: valuesOf(details) }
  const { filled, left } = readLoginFieldAnswer(
    await runLoginField(runtime, peaId, request, TIMEOUT_MS),
    filledSchema,
  )
  return { filled, left }
}
