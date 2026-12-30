import type { SavedDetails } from "@edamame/shared/details"

import { DAY } from "./seed-peas"

export function seedDetails(now: number): SavedDetails[] {
  return [
    {
      id: "details-home",
      label: "Home",
      firstName: "Sam",
      lastName: "Green",
      email: "sam@example.com",
      phone: "07700 900123",
      street: "12 Mill Lane",
      street2: "",
      postcode: "LS1 4AB",
      city: "Leeds",
      region: "",
      country: "GB",
      createdAt: now - 30 * DAY,
      updatedAt: now - 30 * DAY,
    },
  ]
}
