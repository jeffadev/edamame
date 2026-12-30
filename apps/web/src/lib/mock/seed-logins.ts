import type { LoginField, SavedLogin } from "@edamame/shared/logins"

import { DAY, HOUR } from "./seed-peas"

const PASSWORD: LoginField = {
  key: "password",
  label: "Password",
  kind: "password",
}

function named(label: string): LoginField {
  return { key: "username", label, kind: "text" }
}

export const LIBRARY_FIELDS: LoginField[] = [
  named("Card number"),
  { key: "password", label: "PIN", kind: "password" },
]
const BY_EMAIL = [named("Email"), PASSWORD]
const BY_USERNAME = [named("Username"), PASSWORD]
const BY_CUSTOMER: LoginField[] = [
  named("Customer number"),
  { key: "surname", label: "Surname", kind: "text" },
  PASSWORD,
]

/** Site, fields, days since it was saved, time since it was used. */
type Seed = [string, LoginField[], number, number | null]

/** Not in order, and long enough to scroll and search. */
const SEEDS: Seed[] = [
  ["regalpea.example", BY_EMAIL, 220, DAY + 2 * HOUR],
  ["trellis.example", BY_USERNAME, 200, 3 * DAY],
  ["greengrocer.example", BY_EMAIL, 170, 2 * HOUR],
  [
    "my-account.south-valley-water-and-power.example",
    BY_CUSTOMER,
    150,
    41 * DAY,
  ],
  ["cookbooks.example", BY_EMAIL, 120, 12 * DAY],
  ["allotments.example", BY_USERNAME, 96, 30 * DAY],
  ["night-trains.example", BY_EMAIL, 80, 58 * DAY],
  ["bank.example", BY_CUSTOMER, 61, 5 * DAY],
  ["photos.example", BY_EMAIL, 44, DAY],
  ["dentist.example", BY_EMAIL, 30, null],
  ["parcels.example", BY_USERNAME, 18, 4 * HOUR],
  ["wormery.example", BY_USERNAME, 9, 6 * DAY],
  ["seedswap.example", BY_USERNAME, 6, null],
]

export function seedLogins(now: number): SavedLogin[] {
  return SEEDS.map(([site, fields, savedDaysAgo, usedAgo]) => ({
    id: `login-${site}`,
    site,
    fields,
    createdAt: now - savedDaysAgo * DAY,
    updatedAt: now - savedDaysAgo * DAY,
    lastUsedAt: usedAgo === null ? null : now - usedAgo,
  }))
}
