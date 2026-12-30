import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import { WORKER_FILE, writeWorker } from "./plugin.ts"

const ORIGIN = "https://peas.example"

type Listener = (event: Record<string, unknown>) => void

interface FakeCache {
  addAll: (requests: { url: string }[]) => Promise<void>
  match: (key: string) => Promise<string | undefined>
}

let dir = ""

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function makeBuild(script = "console.warn(1)") {
  dir = await mkdtemp(join(tmpdir(), "edamame-sw-"))
  await mkdir(join(dir, "assets"))
  await writeFile(join(dir, "index.html"), "<html></html>")
  await writeFile(join(dir, "assets", "index-abc.js"), script)
  await writeFile(join(dir, "assets", "index-abc.js.map"), "{}")
  return await writeWorker(dir)
}

/** Runs the written worker the way a browser would, with stand-ins around it. */
async function runWorker(oldCaches: string[] = []) {
  const listeners = new Map<string, Listener>()
  const stores = new Map<string, Map<string, string>>(
    oldCaches.map((name) => [name, new Map()]),
  )
  const fetched: string[] = []
  const state = { skippedWaiting: false, claimed: false }
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, listener)
    },
    skipWaiting: () => {
      state.skippedWaiting = true
      return Promise.resolve()
    },
    clients: {
      claim: () => {
        state.claimed = true
        return Promise.resolve()
      },
    },
  }
  const caches = {
    open: (name: string): Promise<FakeCache> => {
      const store = stores.get(name) ?? new Map<string, string>()
      stores.set(name, store)
      return Promise.resolve({
        addAll: (requests) => {
          for (const { url } of requests) {
            store.set(url, `kept ${url}`)
          }
          return Promise.resolve()
        },
        match: (key) => Promise.resolve(store.get(key)),
      })
    },
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
  }
  function fetch(request: { url: string }) {
    fetched.push(request.url)
    return Promise.resolve(`fetched ${request.url}`)
  }
  class FakeRequest {
    readonly url: string
    constructor(url: string) {
      this.url = url
    }
  }
  const code = await readFile(join(dir, WORKER_FILE), "utf8")
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the only way to run a worker script here
  const run = new Function("self", "caches", "fetch", "Request", code) as (
    ...scope: unknown[]
  ) => void
  run(self, caches, fetch, FakeRequest)

  async function fire(type: string, event: Record<string, unknown> = {}) {
    let waited: Promise<unknown> = Promise.resolve()
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise: Promise<unknown>) => {
        waited = promise
      },
    })
    await waited
  }

  async function get(path: string, mode = "cors", method = "GET") {
    let answer: Promise<string> | undefined
    listeners.get("fetch")?.({
      request: { url: `${ORIGIN}${path}`, mode, method },
      respondWith: (response: Promise<string>) => {
        answer = response
      },
    })
    return await answer
  }

  return { fire, get, fetched, state, stores }
}

describe("service worker", () => {
  it("lists the files of the build, without itself or source maps", async () => {
    const { files } = await makeBuild()
    expect(files).toEqual(["assets/index-abc.js", "index.html"])
  })

  it("is the same worker for the same build, and a new one for a new build", async () => {
    const first = await makeBuild()
    const firstCode = await readFile(join(dir, WORKER_FILE), "utf8")
    const again = await writeWorker(dir)
    expect(again.build).toBe(first.build)
    expect(await readFile(join(dir, WORKER_FILE), "utf8")).toBe(firstCode)
    await rm(dir, { recursive: true })
    const changed = await makeBuild("console.warn(2)")
    expect(changed.build).not.toBe(first.build)
  })

  it("keeps the whole build and answers every page with the shell", async () => {
    await makeBuild()
    const worker = await runWorker()
    await worker.fire("install")
    expect(await worker.get("/assets/index-abc.js")).toBe(
      "kept /assets/index-abc.js",
    )
    expect(await worker.get("/p/some-pea", "navigate")).toBe("kept /index.html")
    expect(worker.fetched).toEqual([])
  })

  it("leaves the server's paths and anything it does not hold to the network", async () => {
    await makeBuild()
    const worker = await runWorker()
    await worker.fire("install")
    expect(await worker.get("/api/events")).toBeUndefined()
    expect(await worker.get("/api/peas", "navigate")).toBeUndefined()
    expect(await worker.get("/assets/index-abc.js", "cors", "POST")).toBe(
      undefined,
    )
    expect(await worker.get("/assets/older-chunk.js")).toBe(
      `fetched ${ORIGIN}/assets/older-chunk.js`,
    )
  })

  it("waits until asked, then drops older versions and takes over", async () => {
    const { build } = await makeBuild()
    const worker = await runWorker(["edamame-older", "someone-elses"])
    await worker.fire("install")
    expect(worker.state.skippedWaiting).toBe(false)
    expect([...worker.stores.keys()]).toContain("edamame-older")
    await worker.fire("message", { data: "something else" })
    expect(worker.state.skippedWaiting).toBe(false)
    await worker.fire("message", { data: "activate" })
    expect(worker.state.skippedWaiting).toBe(true)
    await worker.fire("activate")
    expect([...worker.stores.keys()].sort()).toEqual([
      `edamame-${build}`,
      "someone-elses",
    ])
    expect(worker.state.claimed).toBe(true)
  })
})
