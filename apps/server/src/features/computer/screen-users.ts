import { ConflictError } from "../../lib/errors"
import type { ScreenPlace } from "./screen"

/** Longer than a pea thinks between two actions: turns give it back. */
const IDLE_MS = 10 * 60_000
/** How long after a key or a click the user still counts as busy there. */
const USER_BUSY_MS = 60_000

export interface ScreenUser {
  peaId: string
  name: string
  turnId: string
}

interface Use extends ScreenUser {
  place: ScreenPlace
  /** It asked the user to do a step: nobody touches it until they have. */
  waitingForHelp: boolean
  /** Actions still going on: not idle, however long. */
  busy: number
  timer: ReturnType<typeof setTimeout> | undefined
}

/**
 * Who is using the screen. In the browser each pea has a window of its own, so
 * any number can at once. The rest of the desktop has one mouse and keyboard:
 * there they take turns, action by action, and stay off while the user is
 * needed or busy on it.
 *
 * A pea counts from its first action until its turn ends, or a long while
 * without actions. One that asked the user for help stays past the end of that
 * turn; its next turn ends it.
 */
export function createScreenUsers(
  onChange: (peaIds: string[]) => void,
  { idleMs = IDLE_MS, userBusyMs = USER_BUSY_MS } = {},
) {
  const uses = new Map<string, Use>()
  let desktop: Promise<unknown> = Promise.resolve()
  let userActed: { peaId: string | null; at: number } | null = null

  function announce() {
    onChange([...uses.keys()])
  }

  function end(peaId: string) {
    const use = uses.get(peaId)
    if (use) {
      clearTimeout(use.timer)
      uses.delete(peaId)
      announce()
    }
  }

  function restartTimer(use: Use) {
    clearTimeout(use.timer)
    if (use.busy === 0) {
      use.timer = setTimeout(() => {
        end(use.peaId)
      }, idleMs)
    }
  }

  function enter(user: ScreenUser, place: ScreenPlace) {
    let use = uses.get(user.peaId)
    if (!use) {
      use = {
        ...user,
        place,
        waitingForHelp: false,
        busy: 0,
        timer: undefined,
      }
      uses.set(user.peaId, use)
      announce()
    } else if (use.turnId !== user.turnId) {
      // Back from waiting for help: this turn owns it now.
      Object.assign(use, user, { waitingForHelp: false })
    }
    use.place = place
    return use
  }

  function assertDesktopIsFree(peaId: string) {
    const isUserBusy =
      userActed !== null &&
      userActed.peaId !== peaId &&
      Date.now() - userActed.at < userBusyMs
    const isNeeded = [...uses.values()].some(
      (use) =>
        use.peaId !== peaId && use.waitingForHelp && use.place === "desktop",
    )
    if (isUserBusy || isNeeded) {
      throw new ConflictError(
        "The desktop is taken right now. Try again in a few minutes. The browser, computer_exec and browser_read work meanwhile.",
      )
    }
  }

  function inTurn<Result>(action: () => Promise<Result>) {
    const result = desktop.then(action)
    desktop = result.catch(() => undefined)
    return result
  }

  return {
    async use<Result>(
      user: ScreenUser,
      place: ScreenPlace,
      action: () => Promise<Result>,
    ) {
      if (place === "desktop") {
        assertDesktopIsFree(user.peaId)
      }
      const use = enter(user, place)
      use.busy += 1
      restartTimer(use)
      try {
        if (place === "browser") {
          return await action()
        }
        return await inTurn(() => {
          // The user may have come while this one waited.
          assertDesktopIsFree(user.peaId)
          return action()
        })
      } finally {
        use.busy -= 1
        if (uses.get(user.peaId) === use) {
          restartTimer(use)
        }
      }
    },

    /** The peas on it now, the latest to start last. */
    current() {
      return [...uses.keys()]
    },

    /** The user used the mouse or keyboard, looking at this pea's window. */
    userActs(peaId: string | null) {
      userActed = { peaId, at: Date.now() }
    },

    /** The pea asked the user to do a step on the screen. */
    keepForHelp(user: ScreenUser, place: ScreenPlace) {
      const use = enter(user, place)
      use.waitingForHelp = true
      restartTimer(use)
    },

    /** The pea is gone. */
    drop: end,

    /** The turn is over. */
    release({ peaId, turnId }: Pick<ScreenUser, "peaId" | "turnId">) {
      const use = uses.get(peaId)
      if (use?.waitingForHelp && use.turnId === turnId) {
        restartTimer(use)
        return
      }
      end(peaId)
    },
  }
}

export type ScreenUsers = ReturnType<typeof createScreenUsers>
