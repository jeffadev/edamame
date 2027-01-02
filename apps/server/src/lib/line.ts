/** Runs work one at a time, in the order it came. */
export function createLine() {
  let last: Promise<unknown> = Promise.resolve()
  return function inLine<Result>(work: () => Promise<Result>) {
    const result = last.then(work)
    last = result.catch(() => undefined)
    return result
  }
}
