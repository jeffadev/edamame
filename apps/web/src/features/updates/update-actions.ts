import { api } from "@/lib/api/client"
import { putUpdate } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { expectRestart } from "@/lib/live/sync"

/** The bootstrap copy may be old by now. If this fails, that copy stands. */
export async function refreshUpdate() {
  const asked = useLive.getState().update
  try {
    const update = await api().update()
    // Anything pushed while asking is newer than the answer.
    if (useLive.getState().update === asked) {
      putUpdate(update)
    }
  } catch (error) {
    console.warn("Couldn’t ask about updates", error)
  }
}

/** Throws when the server says no, for the sheet to show. */
export async function installUpdate() {
  // Before asking: the server may restart before this tab hears back.
  expectRestart(true)
  try {
    putUpdate(await api().installUpdate())
  } catch (error) {
    expectRestart(false)
    throw error
  }
}
