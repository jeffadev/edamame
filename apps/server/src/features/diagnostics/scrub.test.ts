import { describe, expect, it } from "bun:test"

import { scrub } from "./scrub"

describe("scrubbing a message", () => {
  const cases: [what: string, message: string, clean: string][] = [
    ["an address", "GET https://shop.example/a?b=c failed", "GET [url] failed"],
    [
      "an address without a scheme",
      "see www.shop.example/a now",
      "see [url] now",
    ],
    [
      "an email",
      "no mail for sam@shop.example today",
      "no mail for [email] today",
    ],
    [
      "a path",
      "cannot open /home/sam/notes.txt here",
      "cannot open [path] here",
    ],
    [
      "a path in the home folder",
      "cannot open ~/notes.txt",
      "cannot open [path]",
    ],
    [
      "a quoted path with spaces",
      "cannot open '/home/sam/my notes'",
      "cannot open [path]",
    ],
    [
      "a Windows path",
      "cannot open C:\\Users\\sam\\a.txt",
      "cannot open [path]",
    ],
    [
      "a host",
      "could not reach nas.home.example in time",
      "could not reach [host] in time",
    ],
    [
      "an IPv4 address",
      "nobody at 192.168.1.20 answers",
      "nobody at [ip] answers",
    ],
    [
      "an IPv6 address",
      "nobody at fd7a:115c:a1e0::1 answers",
      "nobody at [ip] answers",
    ],
    [
      "a long number",
      "card 4242 4242 4242 4242 refused",
      "card [number] refused",
    ],
    [
      "an id",
      "pea 01a2c8f9-f9ce-70b2-ae95-5295b94a8db2 left",
      "pea [token] left",
    ],
    [
      "a key",
      "key sk_live_abcdefghij1234567890 refused",
      "key [token] refused",
    ],
    ["a long word", `key ${"abcd".repeat(8)} refused`, "key [token] refused"],
  ]
  for (const [what, message, clean] of cases) {
    it(`takes out ${what}`, () => {
      expect(scrub(message)).toBe(clean)
    })
  }

  it("leaves plain words and small numbers alone", () => {
    const message = "Tools were still running when turn 12 ended"
    expect(scrub(message)).toBe(message)
  })

  it("cuts what is long", () => {
    expect(scrub("word ".repeat(100)).length).toBeLessThanOrEqual(200)
  })
})
