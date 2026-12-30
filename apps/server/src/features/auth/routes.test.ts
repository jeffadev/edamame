import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp, TEST_PASSCODE } from "../../test/app"

function login(passcode: string, headers: Record<string, string> = {}) {
  return {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ passcode }),
  }
}

describe("auth", () => {
  it("guards the API and lets a signed-in browser through", async () => {
    const { app } = await createTestApp({ EDAMAME_AUTH: "on" })
    // A loopback address is no excuse: behind the front proxy all have one.
    const loopback = { requestIP: () => ({ address: "127.0.0.1" }) }
    const refused = await app.request(API.peas, {}, loopback)
    expect(refused.status).toBe(401)
    expect((await app.request(API.events)).status).toBe(401)
    expect(await (await app.request(API.authState)).json()).toEqual({
      required: true,
      authenticated: false,
    })

    const response = await app.request(API.login, login(TEST_PASSCODE))
    const cookie = response.headers.get("set-cookie") ?? ""
    expect(cookie).toContain("HttpOnly")
    expect(cookie).toContain("SameSite=Lax")
    expect(cookie).not.toContain("Secure")
    const headers = { cookie: cookie.split(";")[0] ?? "" }
    expect((await app.request(API.peas, { headers })).status).toBe(200)

    await app.request(API.logout, { method: "POST", headers })
    expect((await app.request(API.peas, { headers })).status).toBe(401)
  })

  it("marks the cookie Secure only behind HTTPS", async () => {
    const { app } = await createTestApp({ EDAMAME_AUTH: "on" })
    const response = await app.request(
      API.login,
      login(TEST_PASSCODE, { "x-forwarded-proto": "https" }),
    )
    expect(response.headers.get("set-cookie")).toContain("Secure")
  })

  it("slows down guessing", async () => {
    const { app } = await createTestApp({ EDAMAME_AUTH: "on" })
    const statuses: number[] = []
    for (let attempt = 0; attempt < 6; attempt++) {
      statuses.push((await app.request(API.login, login("nope"))).status)
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
  })
})
