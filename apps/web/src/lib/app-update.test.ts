import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("sonner", () => ({ toast: { custom: vi.fn() } }))

type Listener = () => void

function fakeWorker(state: string) {
  const listeners: Listener[] = []
  return {
    state,
    postMessage: vi.fn(),
    addEventListener: (_type: string, listener: Listener) => {
      listeners.push(listener)
    },
    becomes(next: string) {
      this.state = next
      listeners.forEach((listener) => {
        listener()
      })
    },
  }
}

type FakeWorker = ReturnType<typeof fakeWorker>

/** A browser with (or without) a version of the app already in charge. */
function fakeBrowser(options: { controlled: boolean; waiting?: FakeWorker }) {
  const found: Listener[] = []
  const changed: Listener[] = []
  const registration = {
    waiting: options.waiting ?? null,
    installing: null as FakeWorker | null,
    update: vi.fn(() => Promise.resolve()),
    addEventListener: (_type: string, listener: Listener) => {
      found.push(listener)
    },
  }
  const container = {
    controller: options.controlled ? {} : null,
    register: vi.fn(() => Promise.resolve(registration)),
    addEventListener: (_type: string, listener: Listener) => {
      changed.push(listener)
    },
  }
  vi.stubGlobal("navigator", { serviceWorker: container })
  const reload = vi.fn()
  vi.stubGlobal("location", { reload })
  return {
    registration,
    reload,
    /** A newer version starts downloading. */
    finds(worker: FakeWorker) {
      registration.installing = worker
      found.forEach((listener) => {
        listener()
      })
    },
    /** A downloaded version is now waiting. */
    waits(worker: FakeWorker) {
      registration.installing = null
      registration.waiting = worker
      worker.becomes("installed")
    },
    changesController() {
      changed.forEach((listener) => {
        listener()
      })
    },
  }
}

async function load() {
  vi.resetModules()
  return await import("./app-update")
}

describe("app update", () => {
  beforeEach(() => {
    vi.stubEnv("PROD", true)
    vi.mocked(toast.custom).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("says nothing the first time the app is kept on a device", async () => {
    const browser = fakeBrowser({ controlled: false })
    const { watchForUpdates } = await load()
    await watchForUpdates()
    const first = fakeWorker("installing")
    browser.finds(first)
    browser.waits(first)
    browser.changesController()
    expect(toast.custom).not.toHaveBeenCalled()
    expect(browser.reload).not.toHaveBeenCalled()
  })

  it("offers a new version and only switches when asked", async () => {
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates, refreshNow } = await load()
    await watchForUpdates()
    const newer = fakeWorker("installing")
    browser.finds(newer)
    expect(toast.custom).not.toHaveBeenCalled()
    browser.waits(newer)
    expect(toast.custom).toHaveBeenCalledOnce()
    expect(newer.postMessage).not.toHaveBeenCalled()
    expect(browser.reload).not.toHaveBeenCalled()

    refreshNow()
    expect(newer.postMessage).toHaveBeenCalledWith("activate")
    expect(browser.reload).not.toHaveBeenCalled()
    browser.changesController()
    browser.changesController()
    expect(browser.reload).toHaveBeenCalledOnce()
  })

  it("takes a version that waited through the last visit, at launch", async () => {
    const waiting = fakeWorker("installed")
    const browser = fakeBrowser({ controlled: true, waiting })
    const { watchForUpdates } = await load()
    await watchForUpdates()
    expect(waiting.postMessage).toHaveBeenCalledWith("activate")
    expect(toast.custom).not.toHaveBeenCalled()
    browser.changesController()
    expect(browser.reload).toHaveBeenCalledOnce()
  })

  it("reloads a tab whose version another tab replaced", async () => {
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates } = await load()
    await watchForUpdates()
    browser.changesController()
    expect(browser.reload).toHaveBeenCalledOnce()
  })

  it("asks the server for a newer version on request", async () => {
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates, checkForUpdate } = await load()
    await watchForUpdates()
    checkForUpdate()
    expect(browser.registration.update).toHaveBeenCalledOnce()
  })

  it("switches without asking to the version the user's own update brought", async () => {
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates, takeNextUpdate } = await load()
    await watchForUpdates()
    takeNextUpdate()
    expect(browser.registration.update).toHaveBeenCalledOnce()
    const newer = fakeWorker("installing")
    browser.finds(newer)
    browser.waits(newer)
    expect(toast.custom).not.toHaveBeenCalled()
    expect(newer.postMessage).toHaveBeenCalledWith("activate")
    browser.changesController()
    expect(browser.reload).toHaveBeenCalledOnce()
  })

  it("asks again for a version that turns up long after that", async () => {
    vi.useFakeTimers()
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates, takeNextUpdate } = await load()
    await watchForUpdates()
    takeNextUpdate()
    vi.advanceTimersByTime(61_000)
    const later = fakeWorker("installing")
    browser.finds(later)
    browser.waits(later)
    expect(toast.custom).toHaveBeenCalledOnce()
    expect(later.postMessage).not.toHaveBeenCalled()
    expect(browser.reload).not.toHaveBeenCalled()
  })

  it("reloads for the user's own update where no build is kept", async () => {
    const reload = vi.fn()
    vi.stubGlobal("navigator", {})
    vi.stubGlobal("location", { reload })
    const { watchForUpdates, takeNextUpdate } = await load()
    await watchForUpdates()
    takeNextUpdate()
    expect(reload).toHaveBeenCalledOnce()
  })

  it("does nothing where the app is not a build", async () => {
    vi.stubEnv("PROD", false)
    const browser = fakeBrowser({ controlled: true })
    const { watchForUpdates, takeNextUpdate } = await load()
    await watchForUpdates()
    takeNextUpdate()
    expect(browser.registration.update).not.toHaveBeenCalled()
    expect(browser.reload).not.toHaveBeenCalled()
    expect(toast.custom).not.toHaveBeenCalled()
  })
})
