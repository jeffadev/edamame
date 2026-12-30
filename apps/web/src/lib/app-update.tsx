import { toast } from "sonner"

import { UpdateToast } from "@/components/update-toast"

/** Matches WORKER_FILE in service-worker/plugin.ts. */
const WORKER_URL = "/sw.js"
/** What the waiting worker listens for: see service-worker/worker.ts. */
const ACTIVATE = "activate"
const CHECK_EVERY_MS = 30 * 60_000
/** If switching versions stalls, a plain reload still gets there. */
const SWITCH_PATIENCE_MS = 4000
/** How long after the user's own update a new version is theirs unasked. */
const TAKE_FOR_MS = 60_000
const TOAST_ID = "app-update"

let registration: ServiceWorkerRegistration | null = null
/** A worker already answers for this page, so a change of worker is an update. */
let isControlled = false
let isSwitching = false
let hasReloaded = false
/** Until then, a version that turns up is switched to, not announced. */
let takeUntil = 0

function reload() {
  if (!hasReloaded) {
    hasReloaded = true
    window.location.reload()
  }
}

function switchTo(worker: ServiceWorker) {
  isSwitching = true
  worker.postMessage(ACTIVATE)
}

/** The "Refresh" button. Drafts are kept: see draft-storage.ts. */
export function refreshNow() {
  const waiting = registration?.waiting
  if (!waiting) {
    reload()
    return
  }
  switchTo(waiting)
  setTimeout(reload, SWITCH_PATIENCE_MS)
}

/** Stays until used or swiped away; the next launch takes the update anyway. */
function announce() {
  toast.custom(() => <UpdateToast onRefresh={refreshNow} />, {
    id: TOAST_ID,
    duration: Infinity,
  })
}

function watchInstalling(found: ServiceWorkerRegistration) {
  const worker = found.installing
  worker?.addEventListener("statechange", () => {
    // Downloaded in full and waiting. The very first one has nothing to replace.
    if (worker.state !== "installed" || !isControlled) {
      return
    }
    if (Date.now() < takeUntil) {
      takeUntil = 0
      refreshNow()
    } else {
      announce()
    }
  })
}

/** Asks the server whether there is a newer version. Cheap, and never reloads. */
export function checkForUpdate() {
  registration?.update().catch(() => {
    // Offline or restarting: the next check finds it.
  })
}

/**
 * The user updated edamame themselves and it is back: the web app that came
 * with it is what they asked for, so the next version found is switched to
 * without "Update ready". Only for a while, as there may be none to find.
 */
export function takeNextUpdate() {
  if (!import.meta.env.PROD) {
    return
  }
  if (!registration) {
    // No build is kept on this device, so a reload is all it takes.
    reload()
    return
  }
  takeUntil = Date.now() + TAKE_FOR_MS
  checkForUpdate()
}

function onControllerChange() {
  // Our own files went with the old version, here or from another tab.
  if (isSwitching || isControlled) {
    reload()
  }
  isControlled = true
}

/**
 * Keeps the app on the device and finds new versions without ever switching
 * under the user: a new one waits for "Refresh", or for the next launch.
 */
export async function watchForUpdates() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    return
  }
  const workers = navigator.serviceWorker
  isControlled = workers.controller !== null
  workers.addEventListener("controllerchange", onControllerChange)
  try {
    const found = await workers.register(WORKER_URL)
    registration = found
    if (found.waiting && isControlled) {
      // It waited through the last visit. Starting up is the moment to take it.
      switchTo(found.waiting)
      return
    }
    watchInstalling(found)
    found.addEventListener("updatefound", () => {
      watchInstalling(found)
    })
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkForUpdate()
      }
    })
    setInterval(checkForUpdate, CHECK_EVERY_MS)
  } catch (error) {
    console.warn("The app could not be kept on this device", error)
  }
}
