import { afterEach, describe, expect, it, spyOn } from "bun:test"

import { createTestApp } from "../../../test/app"

const LOCAL = { requestIP: () => ({ address: "127.0.0.1" }) }
const REMOTE = { requestIP: () => ({ address: "192.168.1.20" }) }
const OWN = { type: "function", name: "computer_exec" }
const SEARCH = { type: "web_search" }

const fetchSpy = spyOn(globalThis, "fetch")

afterEach(() => {
  fetchSpy.mockReset()
})

async function setup({ webSearch = true } = {}) {
  const { app, services } = await createTestApp()
  const abort = new AbortController()
  const refused: string[] = []
  const { key, close } = services.codexGateway.open({
    names: ["computer_exec"],
    webSearch,
    signal: abort.signal,
    onRefused: ({ message }) => refused.push(message),
  })
  const own = { "x-edamame-key": key }
  function post(
    request: unknown,
    headers: Record<string, string> = own,
    env: object = LOCAL,
    path = "/codex/responses",
  ) {
    const body = typeof request === "string" ? request : JSON.stringify(request)
    return app.request(path, { method: "POST", body, headers }, env)
  }
  return { app, abort, refused, close, own, post }
}

describe("the gateway between Codex and the model", () => {
  it("passes on a request with the pea's own tools", async () => {
    const { post, own, refused } = await setup()
    fetchSpy.mockResolvedValue(new Response("data: hi\n\n"))
    const request = { tools: [OWN, SEARCH], input: [{ type: "message" }] }
    const response = await post(request, { ...own, authorization: "Bearer x" })
    expect(await response.text()).toBe("data: hi\n\n")
    const [url, init] = fetchSpy.mock.calls[0] ?? []
    expect(url).toBe("https://chatgpt.com/backend-api/codex/responses")
    expect(init?.body).toBe(JSON.stringify(request))
    const headers = new Headers(init?.headers)
    expect(headers.get("authorization")).toBe("Bearer x")
    expect(headers.has("x-edamame-key")).toBe(false)
    expect(refused).toEqual([])
  })

  it("sends nothing when Codex offers more than that", async () => {
    const { post, refused } = await setup()
    const shell = { type: "function", name: "exec_command" }
    const requests = [
      { tools: [OWN, shell] },
      { tools: [{ type: "custom", name: "apply_patch" }] },
      { tools: [{ type: "custom", name: "computer_exec" }] },
      { tools: [{ type: "local_shell" }] },
      { tools: [{ type: "namespace", name: "mcp__x", tools: [OWN] }] },
      { input: [{ type: "additional_tools", tools: [shell] }] },
      "not json",
    ]
    for (const request of requests) {
      expect((await post(request)).status).toBe(403)
    }
    expect(refused.slice(0, -1)).toEqual([
      "Refusing to run with tools exec_command",
      "Refusing to run with tools apply_patch",
      "Refusing to run with tools computer_exec",
      "Refusing to run with tools local_shell",
      "Refusing to run with tools mcp__x",
      "Refusing to run with tools exec_command",
    ])
    expect(refused.at(-1)).toContain("cannot tell which tools")
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("allows no web search where none belongs", async () => {
    const { post, refused } = await setup({ webSearch: false })
    expect((await post({ tools: [SEARCH] })).status).toBe(403)
    expect(refused).toEqual(["Refusing to run with tools web_search"])
  })

  it("answers nobody but our own Codex, during its turn", async () => {
    const { app, post, own, abort, close } = await setup()
    const ok = { tools: [] }
    const attempts = [
      post(ok, {}),
      post(ok, { "x-edamame-key": "guess" }),
      post(ok, own, REMOTE),
      post(ok, own, {}),
      post(ok, { ...own, "x-forwarded-for": "100.64.0.9" }),
      post(ok, { ...own, "x-forwarded-host": "edamame.example.ts.net" }),
      post(ok, { ...own, "tailscale-user-login": "someone@example.com" }),
      post(ok, own, LOCAL, "/codex/models"),
      post(ok, own, LOCAL, "/codex/responses/../../wham/usage"),
      app.request("/codex/responses", { headers: own }, LOCAL),
    ]
    for (const attempt of attempts) {
      expect((await attempt).status).toBe(404)
    }
    abort.abort()
    expect((await post(ok)).status).toBe(404)
    close()
    expect((await post(ok)).status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
