/** Says whether one more is fine: at most `max` in any `windowMs`. */
export function createRateLimit(
  max: number,
  windowMs: number,
  now: () => number = Date.now,
) {
  let times: number[] = []
  return function mayPass() {
    const since = now() - windowMs
    times = times.filter((at) => at > since)
    if (times.length >= max) {
      return false
    }
    times.push(now())
    return true
  }
}
