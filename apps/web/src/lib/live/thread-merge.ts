import type { Message, ThreadItem, ThreadPage } from "@edamame/shared/thread"

import type { ThreadState } from "./state"

export function itemId(item: ThreadItem) {
  return item.type === "message" ? item.message.id : item.activity.id
}

/**
 * Appends buffered text that may repeat the end of what we already have: a
 * page fetched mid-reply can include words whose deltas also arrived live.
 */
export function joinOverlapping(base: string, tail: string) {
  const longest = Math.min(base.length, tail.length)
  for (let size = longest; size > 0; size--) {
    if (base.endsWith(tail.slice(0, size))) {
      return base + tail.slice(size)
    }
  }
  return base + tail
}

function mergeMessage(current: Message, next: Message): Message {
  if (next.status !== "streaming") {
    return next
  }
  // A finished message never goes back to streaming.
  if (current.status !== "streaming") {
    return current
  }
  // Deltas may have run ahead of the snapshot in this event.
  return current.text.length > next.text.length &&
    current.text.startsWith(next.text)
    ? { ...next, text: current.text }
    : next
}

export function mergeItem(current: ThreadItem, next: ThreadItem): ThreadItem {
  if (current.type === "message" && next.type === "message") {
    return { ...next, message: mergeMessage(current.message, next.message) }
  }
  if (
    current.type === "activity" &&
    next.type === "activity" &&
    current.activity.status !== "running" &&
    next.activity.status === "running"
  ) {
    return current
  }
  return next
}

/** Adds or replaces one item, keeping the list ordered by seq. */
export function upsertItem(items: ThreadItem[], next: ThreadItem) {
  const id = itemId(next)
  // Almost every change is to one of the newest items: look from the end.
  const index = items.findLastIndex((item) => itemId(item) === id)
  const current = items[index]
  if (current) {
    const merged = mergeItem(current, next)
    if (merged.seq === current.seq) {
      return items.with(index, merged)
    }
    return upsertItem(items.toSpliced(index, 1), merged)
  }
  const after = items.findLastIndex((item) => item.seq < next.seq)
  return items.toSpliced(after + 1, 0, next)
}

function withPending(thread: ThreadState, item: ThreadItem): ThreadItem {
  const pending =
    item.type === "message" ? thread.pendingDeltas[item.message.id] : undefined
  if (
    item.type !== "message" ||
    item.message.status !== "streaming" ||
    pending === undefined
  ) {
    return item
  }
  const text = joinOverlapping(item.message.text, pending)
  return { ...item, message: { ...item.message, text } }
}

export function putItem(thread: ThreadState, item: ThreadItem): ThreadState {
  const { [itemId(item)]: _used, ...pendingDeltas } = thread.pendingDeltas
  return {
    ...thread,
    items: upsertItem(thread.items, withPending(thread, item)),
    pendingDeltas,
  }
}

export function appendDelta(
  thread: ThreadState,
  messageId: string,
  delta: string,
): ThreadState {
  const index = thread.items.findLastIndex((item) => itemId(item) === messageId)
  const item = thread.items[index]
  if (!item) {
    const buffered = thread.pendingDeltas[messageId] ?? ""
    return {
      ...thread,
      pendingDeltas: {
        ...thread.pendingDeltas,
        [messageId]: buffered + delta,
      },
    }
  }
  if (item.type !== "message" || item.message.status !== "streaming") {
    return thread
  }
  const message = { ...item.message, text: item.message.text + delta }
  return { ...thread, items: thread.items.with(index, { ...item, message }) }
}

function putAll(thread: ThreadState, items: ThreadItem[]) {
  return items.reduce(putItem, thread)
}

/** Older items loaded by scrolling up. */
export function mergeOlderPage(
  thread: ThreadState,
  page: ThreadPage,
): ThreadState {
  return { ...putAll(thread, page.items), nextBefore: page.nextBefore }
}

/**
 * The newest page, on opening a thread or after a reconnect. If it connects to
 * what we already hold, older loaded items stay, so the scroll position does
 * too. If there's a gap, the page wins.
 */
export function mergeLatestPage(
  thread: ThreadState,
  page: ThreadPage,
): ThreadState {
  const first = page.items[0]
  const last = page.items.at(-1)
  const newestHeld = thread.items.at(-1)
  const connects =
    thread.loaded &&
    (page.nextBefore === null ||
      (first !== undefined &&
        newestHeld !== undefined &&
        newestHeld.seq >= first.seq))
  if (connects) {
    return putAll(thread, page.items)
  }
  // Items that arrived live while the page was on its way are newer than it.
  const live = thread.items.filter(
    (item) =>
      last === undefined ||
      item.seq > last.seq ||
      page.items.some((paged) => itemId(paged) === itemId(item)),
  )
  return {
    ...putAll({ ...thread, items: live }, page.items),
    nextBefore: page.nextBefore,
    loaded: true,
  }
}
