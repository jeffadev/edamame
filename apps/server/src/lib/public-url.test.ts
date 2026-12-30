import { describe, expect, it } from "bun:test"

import { isPublicUrl } from "./public-url"

describe("isPublicUrl", () => {
  it.each([
    "http://localhost:7327/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://192.168.1.1/admin",
    "http://100.64.0.7:7327/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
    "https://edamame.tail1234.ts.net/",
    "file:///etc/passwd",
    "not a url",
  ])("refuses %s", async (url) => {
    expect(await isPublicUrl(url)).toBe(false)
  })

  it("allows public addresses", async () => {
    expect(await isPublicUrl("https://1.1.1.1/")).toBe(true)
    expect(await isPublicUrl("http://[2606:4700:4700::1111]/")).toBe(true)
  })
})
