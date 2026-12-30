import type { Pea, PeaStatus } from "@edamame/shared/peas"

const STATUS_TEXT: Record<PeaStatus, string | null> = {
  idle: null,
  tidying: null,
  queued: "waiting for a turn",
  thinking: "thinking",
  typing: "typing",
  using_computer: "working",
  browsing: "working",
  remembering: "remembering",
  sprouting: "sprouting a pea",
}

/** Tidying is quiet housekeeping: it never counts as busy. */
export function isBusy(status: PeaStatus) {
  return STATUS_TEXT[status] !== null
}

/** What to say while a pea works, or null when there's nothing to say. */
export function busyText({ status }: Pick<Pea, "status">) {
  return STATUS_TEXT[status]
}

/** Pinned peas aside, the most recently active come first. */
export function byRecent(a: Pea, b: Pea) {
  return lastActiveAt(b) - lastActiveAt(a)
}

export function lastActiveAt(pea: Pea) {
  return pea.lastMessage?.createdAt ?? pea.createdAt
}
