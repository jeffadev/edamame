/** UUIDv7: sorts by creation time. */
export function newId() {
  return Bun.randomUUIDv7()
}
