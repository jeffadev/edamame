import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { API } from "@edamame/shared/routes"
import type { Bootstrap } from "@edamame/shared/settings"
import type { Release, UpdateStatus } from "@edamame/shared/updates"
import { describe, expect, it } from "bun:test"

import { createFakeSink, createTestApp } from "../../test/app"
import { createReleaseLookup } from "./lookup"
import { installedVersion, isNewer, plainVersion } from "./version"

const RELEASE: Release = {
  version: "0.2.0",
  url: "https://github.com/someone/edamame/releases/tag/v0.2.0",
  publishedAt: 1,
}

interface Setup {
  version?: string
  isRelease?: boolean
  latest?: Release | null
  /** Left out, this install cannot update itself. */
  exitCode?: Promise<number>
}

async function setup({ version = "0.1.0", ...options }: Setup = {}) {
  const latest = options.latest === undefined ? RELEASE : options.latest
  const found = { latest, isOffline: false, runs: 0 }
  const t = await createTestApp({}, createFakeSink(), {
    installed: { version, isRelease: options.isRelease ?? true },
    findLatest: () =>
      found.isOffline
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(found.latest),
    runUpdate: options.exitCode
      ? () => {
          found.runs += 1
          return options.exitCode ?? Promise.resolve(0)
        }
      : null,
  })
  const status = () => t.read<UpdateStatus>(API.update)
  const statuses = () =>
    t.events.flatMap((event) =>
      event.type === "update.status" ? [event.update.state] : [],
    )
  return { t, found, status, statuses }
}

describe("versions", () => {
  it("reads what releases and clones are called", () => {
    expect(plainVersion("v0.2.0\n")).toBe("0.2.0")
    expect(plainVersion("v1.10.3-4-gabc1234-dirty")).toBe("1.10.3")
    expect(plainVersion("abc1234")).toBeNull()
    expect(plainVersion("v1.2")).toBeNull()
    expect(plainVersion("1.2.3.4")).toBeNull()
  })

  it("knows which of two is newer", () => {
    expect(isNewer("0.2.0", "0.1.9")).toBe(true)
    expect(isNewer("0.10.0", "0.9.0")).toBe(true)
    expect(isNewer("1.0.0", "1.0.0")).toBe(false)
    expect(isNewer("0.9.9", "1.0.0")).toBe(false)
    expect(isNewer("nonsense", "1.0.0")).toBe(false)
  })

  it("tells a release from a deployed clone, and from neither", async () => {
    const release = await mkdtemp(join(tmpdir(), "edamame-test-"))
    const clone = await mkdtemp(join(tmpdir(), "edamame-test-"))
    await writeFile(join(release, "VERSION"), "v0.3.0\n")
    await writeFile(join(clone, ".deployed-version"), "v0.3.0-2-gabc1234\n")
    expect(installedVersion(release)).toEqual({
      version: "0.3.0",
      isRelease: true,
    })
    expect(installedVersion(clone)).toEqual({
      version: "0.3.0",
      isRelease: false,
    })
    expect(installedVersion(tmpdir())).toBeNull()
  })
})

describe("looking for a release", () => {
  function github(answers: Response[]) {
    const requests: Request[] = []
    const fetcher = ((address: string, init?: RequestInit) => {
      requests.push(new Request(address, init))
      return Promise.resolve(answers.shift() ?? new Response(null))
    }) as typeof fetch
    return { requests, find: createReleaseLookup("someone/edamame", fetcher) }
  }

  it("reads the latest one, and makes its address itself", async () => {
    const body = {
      tag_name: "v0.2.0",
      html_url: "https://elsewhere.example/",
      published_at: "2026-12-30T00:00:00Z",
    }
    const { find, requests } = github([
      Response.json(body, { headers: { etag: '"one"' } }),
      new Response(null, { status: 304 }),
    ])
    const expected = { ...RELEASE, publishedAt: Date.UTC(2026, 11, 30) }
    expect(await find()).toEqual(expected)
    expect(await find()).toEqual(expected)
    expect(requests[0]?.url).toBe(
      "https://api.github.com/repos/someone/edamame/releases/latest",
    )
    expect(requests[1]?.headers.get("if-none-match")).toBe('"one"')
    expect(requests[0]?.headers.has("cookie")).toBe(false)
  })

  it("finds none where there is none, and says when GitHub is down", async () => {
    const { find } = github([
      new Response(null, { status: 404 }),
      Response.json({ tag_name: "nightly" }),
      new Response(null, { status: 503 }),
    ])
    expect(await find()).toBeNull()
    expect(await find()).toBeNull()
    await expect(find()).rejects.toThrow("503")
  })
})

describe("updates", () => {
  it("says nothing until it has looked, then offers the newer release", async () => {
    const { t, status } = await setup()
    const before = await t.read<Bootstrap>(API.bootstrap)
    const nothing: UpdateStatus = {
      current: "0.1.0",
      latest: null,
      canInstall: false,
      state: "idle",
    }
    expect(before.update).toEqual(nothing)
    t.events.length = 0
    await t.services.updates.look()
    await t.services.updates.look()
    expect((await status()).latest).toEqual(RELEASE)
    expect(t.events).toEqual([
      { type: "update.status", update: { ...nothing, latest: RELEASE } },
    ])
  })

  it("offers nothing that is not newer", async () => {
    const same = await setup({ version: "0.2.0" })
    await same.t.services.updates.look()
    expect((await same.status()).latest).toBeNull()
    const none = await setup({ latest: null })
    await none.t.services.updates.look()
    expect((await none.status()).latest).toBeNull()
  })

  it("does not look when nobody knows which edamame this is", async () => {
    const t = await createTestApp()
    await t.services.updates.look()
    expect(await t.read<UpdateStatus>(API.update)).toEqual({
      current: null,
      latest: null,
      canInstall: false,
      state: "idle",
    })
  })

  it("keeps what it knew when it cannot look", async () => {
    const { t, found, status } = await setup()
    await t.services.updates.look()
    found.isOffline = true
    await t.services.updates.look()
    expect((await status()).latest).toEqual(RELEASE)
  })

  it("looks right away when asked, and tells every open page", async () => {
    const { t, found, statuses } = await setup({ latest: null })
    const upToDate = await t.call("POST", API.updateCheck)
    expect(upToDate.status).toBe(200)
    expect(await upToDate.json()).toMatchObject({ latest: null })
    found.latest = RELEASE
    const newer = await t.call("POST", API.updateCheck)
    expect(await newer.json()).toMatchObject({ latest: RELEASE })
    expect(statuses()).toEqual(["idle"])
  })

  it("says so when it was asked to look and cannot", async () => {
    const { t, found, status } = await setup()
    await t.services.updates.look()
    found.isOffline = true
    const offline = await t.call("POST", API.updateCheck)
    expect(offline.status).toBe(502)
    expect(await offline.text()).toContain("GitHub did not say")
    expect((await status()).latest).toEqual(RELEASE)

    const off = await createTestApp()
    expect((await off.call("POST", API.updateCheck)).status).toBe(409)
  })

  it("installs once, however often it is asked", async () => {
    const done = Promise.withResolvers<number>()
    const { t, found, status, statuses } = await setup({
      exitCode: done.promise,
    })
    await t.services.updates.look()
    expect((await status()).canInstall).toBe(true)
    const first = await t.call("POST", API.updateInstall)
    const second = await t.call("POST", API.updateInstall)
    expect(first.status).toBe(202)
    expect(await second.json()).toMatchObject({ state: "installing" })
    expect(found.runs).toBe(1)
    // It ends without a restart: there was nothing newer after all.
    found.latest = null
    done.resolve(0)
    await Bun.sleep(5)
    expect(await status()).toMatchObject({ state: "idle", latest: null })
    expect(statuses()).toEqual(["idle", "installing", "idle", "idle"])
  })

  it("says so when the update did not go in, and can try again", async () => {
    const { t, found, status } = await setup({ exitCode: Promise.resolve(1) })
    await t.services.updates.look()
    await t.call("POST", API.updateInstall)
    await Bun.sleep(5)
    expect(await status()).toMatchObject({ state: "failed", latest: RELEASE })
    expect(await t.problems()).toMatchObject([
      {
        where: "updates.install",
        message: "The update did not go in",
        context: { exitCode: 1 },
      },
    ])
    await t.call("POST", API.updateInstall)
    expect(found.runs).toBe(2)
  })

  it("refuses when there is nothing to install, or no way to", async () => {
    const upToDate = await setup({
      version: "0.2.0",
      exitCode: Promise.resolve(0),
    })
    await upToDate.t.services.updates.look()
    const nothing = await upToDate.t.call("POST", API.updateInstall)
    expect(nothing.status).toBe(409)

    const clone = await setup({
      isRelease: false,
      exitCode: Promise.resolve(0),
    })
    await clone.t.services.updates.look()
    expect(await clone.status()).toMatchObject({
      latest: RELEASE,
      canInstall: false,
    })
    const refused = await clone.t.call("POST", API.updateInstall)
    expect(refused.status).toBe(409)
    expect(await refused.text()).toContain("edamame update")
    expect(clone.found.runs).toBe(0)
  })

  it("lets no other site start an update", async () => {
    const { t, found } = await setup({ exitCode: Promise.resolve(0) })
    await t.services.updates.look()
    const response = await t.app.request(API.updateInstall, {
      method: "POST",
      headers: { origin: "https://elsewhere.example", host: "edamame.test" },
    })
    expect(response.status).toBe(403)
    expect(found.runs).toBe(0)
  })
})
