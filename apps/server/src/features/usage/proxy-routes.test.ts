import { API } from "@edamame/shared/routes"
import type { UsageSummary } from "@edamame/shared/usage"
import { afterEach, describe, expect, it, spyOn } from "bun:test"

import { createTestApp } from "../../test/app"

const LOCAL = { requestIP: () => ({ address: "127.0.0.1" }) }
const REMOTE = { requestIP: () => ({ address: "192.168.1.20" }) }
const SSE = [
  'data: {"type":"message_start","message":{"model":"claude-haiku-5-5","usage":{"input_tokens":10,"cache_read_input_tokens":500,"cache_creation_input_tokens":90,"output_tokens":1}}}',
  'data: {"type":"message_delta","usage":{"output_tokens":20}}',
  "",
].join("\n\n")

const fetchSpy = spyOn(globalThis, "fetch")

afterEach(() => {
  fetchSpy.mockReset()
})

async function setup(signal = new AbortController().signal) {
  const t = await createTestApp()
  const contexts: number[] = []
  const { baseUrl, close } = t.services.proxy.open({
    peaId: "pea",
    peaName: "Mabel",
    hue: 1,
    turnId: "turn",
    kind: "chat",
    signal,
    mainToolPrefix: "mcp__pea__",
    onContextTokens: (tokens) => contexts.push(tokens),
  })
  const path = `${new URL(baseUrl).pathname}/v1/messages?beta=true`
  function post(url: string, env: object, headers = {}, tool = "mcp__pea__x") {
    const body = JSON.stringify({ model: "m", tools: [{ name: tool }] })
    return t.app.request(url, { method: "POST", body, headers }, env)
  }
  return { ...t, contexts, close, path, post }
}

describe("usage proxy", () => {
  it("forwards untouched and records what was used", async () => {
    const { path, post, contexts, read } = await setup()
    fetchSpy.mockResolvedValue(
      new Response(SSE, { headers: { "content-type": "text/event-stream" } }),
    )
    const response = await post(path, LOCAL, { authorization: "Bearer x" })
    expect(await response.text()).toBe(SSE)
    const [url, init] = fetchSpy.mock.calls[0] ?? []
    expect(url).toBe("https://api.anthropic.com/v1/messages?beta=true")
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer x")
    expect(contexts).toEqual([600])

    await Bun.sleep(10)
    const usage = await read<UsageSummary>(`${API.usage}?period=today`)
    expect(usage.totals).toMatchObject({ requests: 1, totalTokens: 620 })
    expect(usage.byPea[0]?.name).toBe("Mabel")
  })

  it("ignores side requests when measuring the context", async () => {
    const { path, post, contexts } = await setup()
    fetchSpy.mockResolvedValue(
      new Response(SSE, { headers: { "content-type": "text/event-stream" } }),
    )
    await (await post(path, LOCAL, {}, "other")).text()
    expect(contexts).toEqual([])
  })

  it("answers nobody but our own CLI, during its turn", async () => {
    const stop = new AbortController()
    const { path, post, close } = await setup(stop.signal)
    const wrongSecret = path.replace(/^\/proxy\/[^/]+/, "/proxy/guess")
    const attempts = [
      post(wrongSecret, LOCAL),
      post(path, REMOTE),
      post(path, {}),
      post(path, LOCAL, { "x-forwarded-for": "100.64.0.9" }),
      post(path, LOCAL, { "x-forwarded-host": "edamame.example.ts.net" }),
      post(path, LOCAL, { "tailscale-user-login": "someone@example.com" }),
      post(path.replace("/pea/", "/other/"), LOCAL),
    ]
    for (const response of await Promise.all(
      attempts.map((attempt) => Promise.resolve(attempt)),
    )) {
      expect(response.status).toBe(404)
    }
    stop.abort()
    expect((await post(path, LOCAL)).status).toBe(404)
    close()
    expect((await post(path, LOCAL)).status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
