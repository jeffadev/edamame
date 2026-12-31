import { errorMessage } from "../../lib/text"
import type { RuntimeName } from "./runtime"
import { openScreenStream, type ScreenPlace, showOnScreen } from "./screen"
import type { ScreenUsers } from "./screen-users"

/** VNC messages of a key or the mouse: a viewer that only looks sends none. */
const INPUT_MESSAGES = new Set([4, 5, 255])

function isUserInput(data: Uint8Array) {
  return INPUT_MESSAGES.has(data[0] ?? 0)
}

interface ScreenViewsOptions {
  /** Null while there is nothing to look at. */
  runtime: () => RuntimeName | null
  users: ScreenUsers
  placeOf: (peaId: string) => ScreenPlace
}

/** The live views that are open, and whose window they get to see. */
export function createScreenViews({
  runtime,
  users,
  placeOf,
}: ScreenViewsOptions) {
  /** The newest last. */
  const views: { peaId: string | null }[] = []

  /** Of a view opened for nobody in particular: who is on the screen now. */
  function shownPea() {
    const view = views.at(-1)
    return view ? (view.peaId ?? users.current().at(-1) ?? null) : null
  }

  function refresh() {
    const available = runtime()
    if (!available) {
      return
    }
    const peaId = shownPea()
    const pea = peaId === null ? null : { id: peaId, place: placeOf(peaId) }
    showOnScreen(available, pea).catch((error: unknown) => {
      console.error("Could not show a pea's window:", errorMessage(error))
    })
  }

  return {
    /** The pea went from the browser to the desktop, or back. */
    moved(peaId: string) {
      if (shownPea() === peaId) {
        refresh()
      }
    },

    /** A VNC byte stream. The pea's window comes to the front and stays there. */
    open(
      available: RuntimeName,
      peaId: string | null,
      onData: (chunk: Uint8Array) => Promise<void>,
      onEnd: () => void,
    ) {
      const stream = openScreenStream(available, onData, onEnd)
      const view = { peaId }
      views.push(view)
      refresh()
      return {
        write(data: Uint8Array) {
          if (isUserInput(data)) {
            users.userActs(shownPea())
          }
          stream.write(data)
        },
        close() {
          const at = views.indexOf(view)
          if (at !== -1) {
            views.splice(at, 1)
            refresh()
          }
          stream.close()
        },
      }
    },
  }
}
