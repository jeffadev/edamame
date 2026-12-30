/// <reference lib="webworker" />
// The app, kept on the device. It opens at once, keeps every screen it needs
// while the server is replaced under it, and a new version waits here until
// the user asks for it. The server's own paths are never answered from here.
declare const self: ServiceWorkerGlobalScope
/** Put in front of this file by the build: see plugin.ts. */
declare const __BUILD__: string
declare const __FILES__: string[]

const PREFIX = "edamame-"
const CACHE = `${PREFIX}${__BUILD__}`
const SHELL = "/index.html"
const SERVER_PATH_PATTERN = /^\/(api|proxy|health)(\/|$)/
/** What the page sends to switch to the version that is waiting. */
const ACTIVATE = "activate"

/** All files of one build, or none: a half-fetched version is never used. */
async function download() {
  const cache = await caches.open(CACHE)
  // "reload" goes past the browser's own cache, which may hold an older file.
  await cache.addAll(
    __FILES__.map((file) => new Request(file, { cache: "reload" })),
  )
}

async function takeOver() {
  const names = await caches.keys()
  await Promise.all(
    names
      .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)),
  )
  await self.clients.claim()
}

async function answer(request: Request, path: string) {
  const cache = await caches.open(CACHE)
  // The app routes itself: every page is the same shell.
  const kept = await cache.match(request.mode === "navigate" ? SHELL : path)
  return kept ?? fetch(request)
}

self.addEventListener("install", (event) => {
  event.waitUntil(download())
})

self.addEventListener("activate", (event) => {
  event.waitUntil(takeOver())
})

self.addEventListener("message", (event) => {
  if (event.data === ACTIVATE) {
    void self.skipWaiting()
  }
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  const isOurs =
    request.method === "GET" &&
    url.origin === self.location.origin &&
    !SERVER_PATH_PATTERN.test(url.pathname)
  if (isOurs) {
    event.respondWith(answer(request, url.pathname))
  }
})
