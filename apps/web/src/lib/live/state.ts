import type { ComputerStatus } from "@edamame/shared/computer"
import type { Pea } from "@edamame/shared/peas"
import type { Routine } from "@edamame/shared/routines"
import type { Bootstrap, CliHealth, Settings } from "@edamame/shared/settings"
import type { ThreadItem } from "@edamame/shared/thread"
import type { UpdateStatus } from "@edamame/shared/updates"

/** One thread as far as this device has loaded it. */
export interface ThreadState {
  /** Ascending by seq, no duplicates. */
  items: ThreadItem[]
  /** Pass as `before` to load older items; null once the start is loaded. */
  nextBefore: number | null
  loaded: boolean
  /** Text for messages whose `thread.item` hasn't arrived yet, by id. */
  pendingDeltas: Record<string, string>
}

export interface LiveState {
  settings: Settings | null
  models: Bootstrap["models"]
  clis: CliHealth[]
  serverVersion: string
  peas: Record<string, Pea>
  computer: ComputerStatus | null
  /** Null until the server says, and for good with one that never does. */
  update: UpdateStatus | null
  /** Only threads opened on this device since the last reconnect. */
  threads: Record<string, ThreadState>
  /** By pea; missing until that pea's routines are asked for. */
  routines: Record<string, Routine[]>
}

export const EMPTY_THREAD: ThreadState = {
  items: [],
  nextBefore: null,
  loaded: false,
  pendingDeltas: {},
}

export const INITIAL_LIVE_STATE: LiveState = {
  settings: null,
  models: [],
  clis: [],
  serverVersion: "",
  peas: {},
  computer: null,
  update: null,
  threads: {},
  routines: {},
}
