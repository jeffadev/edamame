import { z } from "zod"

/**
 * Who and where the user is, for the forms of shops and bookings: saved once,
 * filled in by the server. A pea learns what the user calls them, and the city,
 * region and country. The rest never reaches a pea, a thread, an event or a log.
 */

export const DETAILS_LABEL_MAX = 40
export const DETAILS_TEXT_MAX = 120
export const DETAILS_FALLBACK_LABEL = "Home"

/** ISO 3166-1. */
export const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  )

/** "GB" as people say it. Empty stays empty. */
export function countryName(code: string) {
  return code === ""
    ? ""
    : (new Intl.DisplayNames("en", { type: "region" }).of(code) ?? code)
}

const text = z.string().trim().max(DETAILS_TEXT_MAX)

/** Empty means not given, for all but the first name and the email. */
export const detailsInputSchema = z.object({
  /** What the user calls them, like Home or Work. */
  label: z.string().trim().max(DETAILS_LABEL_MAX),
  firstName: text.min(1),
  lastName: text,
  email: z.email().max(DETAILS_TEXT_MAX),
  phone: text,
  street: text,
  /** Flat, floor, company. */
  street2: text,
  postcode: text,
  city: text,
  /** State, province or county. */
  region: text,
  country: z.union([z.literal(""), z.enum(COUNTRY_CODES)]),
})
export type DetailsInput = z.infer<typeof detailsInputSchema>

/** For the user's own app, to look at and change. */
export const savedDetailsSchema = detailsInputSchema.extend({
  id: z.string(),
  /** These two are empty only when what was saved cannot be read any more. */
  firstName: z.string(),
  email: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
})
export type SavedDetails = z.infer<typeof savedDetailsSchema>
