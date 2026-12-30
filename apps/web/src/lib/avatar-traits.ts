export const EYES = ["dots", "tall", "happy", "sleepy", "wide", "wink"] as const
export const MOUTHS = ["smile", "grin", "oh", "cat", "smirk", "tongue"] as const
export const CHEEKS = ["blush", "freckles", "round"] as const
export const TOPPERS = [
  "leaf",
  "sprout",
  "tendril",
  "flower",
  "bow",
  "beanie",
  "hood",
] as const
export const EXTRAS = ["none", "glasses", "brows"] as const

export interface AvatarTraits {
  eyes: (typeof EYES)[number]
  mouth: (typeof MOUTHS)[number]
  cheeks: (typeof CHEEKS)[number]
  topper: (typeof TOPPERS)[number]
  extra: (typeof EXTRAS)[number]
  /** Degrees. */
  tilt: number
  /** Half the distance between the eyes, in a 100-wide drawing. */
  eyeGap: number
  /** Vertical centre of the eyes. */
  eyeY: number
}

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193
const TWO_32 = 4_294_967_296
const MAX_TILT = 7

/** FNV-1a: tiny, stable, and spreads short seeds well. */
function hashSeed(seed: string) {
  let hash = FNV_OFFSET
  for (const char of seed) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), FNV_PRIME)
  }
  return hash >>> 0
}

/** Mulberry32: the same seed gives the same run of numbers, forever. */
function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / TWO_32
  }
}

/**
 * What a pea looks like, from its seed alone. The order of the draws is part
 * of the design: changing it gives every pea a new face.
 */
export function avatarTraits(seed: string): AvatarTraits {
  const random = createRandom(hashSeed(seed))
  function pick<T>(options: readonly [T, ...T[]]): T {
    return options[Math.floor(random() * options.length)] ?? options[0]
  }
  return {
    eyes: pick(EYES),
    mouth: pick(MOUTHS),
    cheeks: pick(CHEEKS),
    topper: pick(TOPPERS),
    // Mostly bare-faced, so glasses stay special.
    extra: random() < 0.6 ? "none" : pick(["glasses", "brows"]),
    tilt: Math.round((random() * 2 - 1) * MAX_TILT),
    eyeGap: 12 + Math.round(random() * 5),
    eyeY: 53 + Math.round(random() * 4),
  }
}
