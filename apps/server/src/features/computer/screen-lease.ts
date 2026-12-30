import { ConflictError } from "../../lib/errors"

/** Longer than a pea thinks between two actions: turns give it back. */
const IDLE_MS = 10 * 60_000

export interface ScreenUser {
  peaId: string
  name: string
  turnId: string
}

interface Holder extends ScreenUser {
  /** It asked the user to do a step: the screen stays its until they have. */
  waitingForHelp: boolean
}

/**
 * One pea on the screen at a time: two hands on one mouse help nobody. Taken
 * by the first screen action of a turn, given back when the turn ends, or
 * after a long while without actions. A pea that asked the user for help
 * keeps it past the end of that turn, so nobody else moves the page the user
 * is signing in on; its next turn gives it back.
 */
export function createScreenLease(
  onChange: (peaId: string | null) => void,
  idleMs = IDLE_MS,
) {
  let holder: Holder | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Actions of the holder still going on: not idle, however long. */
  let busy = 0

  function free() {
    clearTimeout(timer)
    holder = null
    onChange(null)
  }

  function restartTimer() {
    clearTimeout(timer)
    if (busy === 0) {
      timer = setTimeout(free, idleMs)
    }
  }

  return {
    async use<Result>(user: ScreenUser, action: () => Promise<Result>) {
      if (holder && holder.peaId !== user.peaId) {
        throw new ConflictError(
          `${holder.name} is using the screen right now. Try again in a few minutes. computer_exec and browser_read work meanwhile.`,
        )
      }
      if (!holder) {
        holder = { ...user, waitingForHelp: false }
        busy = 0
        onChange(user.peaId)
      } else if (holder.turnId !== user.turnId) {
        // Back from waiting for help: this turn owns it now.
        holder = { ...user, waitingForHelp: false }
      }
      busy += 1
      restartTimer()
      try {
        return await action()
      } finally {
        if ((holder as Holder | null)?.turnId === user.turnId) {
          busy -= 1
          restartTimer()
        }
      }
    },

    /** The pea asked the user to do a step on the screen. */
    keepForHelp(user: ScreenUser) {
      if (!holder) {
        holder = { ...user, waitingForHelp: true }
        busy = 0
        onChange(user.peaId)
        restartTimer()
      } else if (holder.peaId === user.peaId) {
        holder = { ...holder, turnId: user.turnId, waitingForHelp: true }
      }
    },

    /** The pea is gone: nobody is coming back for the screen. */
    drop(peaId: string) {
      if (holder?.peaId === peaId) {
        free()
      }
    },

    /** The turn is over. */
    release({ peaId, turnId }: Pick<ScreenUser, "peaId" | "turnId">) {
      if (holder?.peaId !== peaId) {
        return
      }
      if (holder.turnId === turnId && holder.waitingForHelp) {
        restartTimer()
        return
      }
      free()
    },
  }
}

export type ScreenLease = ReturnType<typeof createScreenLease>
