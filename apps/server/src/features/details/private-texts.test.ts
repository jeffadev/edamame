import { describe, expect, it } from "bun:test"

import { privateTexts } from "./private-texts"

const HOME = {
  ...{ label: "Home", firstName: "Sam", lastName: "Green" },
  ...{ email: "sam@example.com", phone: "+1 503-555-0123" },
  ...{ street: "12 Mill Lane", street2: "Flat", postcode: "LS1 4AB" },
  ...{ city: "Leeds", region: "West Yorkshire", country: "GB" as const },
}

describe("privateTexts", () => {
  it("covers a name, phone and postcode the ways a page writes them", () => {
    const texts = privateTexts(HOME)
    for (const text of [
      ...["Sam Green", "Green, Sam", "sam@example.com", "12 Mill Lane"],
      ...["LS1 4AB", "LS14AB", "(503) 555-0123", "5035550123"],
    ]) {
      expect(texts).toContain(text)
    }
  })

  it("leaves out what peas know and what is too short to look for", () => {
    const texts = privateTexts(HOME)
    for (const text of ["Leeds", "West Yorkshire", "Sam", "Flat", ""]) {
      expect(texts).not.toContain(text)
    }
  })
})
