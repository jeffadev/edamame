import { z } from "zod"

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
export const MAX_TILT = 7
export const MIN_EYE_GAP = 12
export const MAX_EYE_GAP = 17
export const MIN_EYE_Y = 53
export const MAX_EYE_Y = 57

export const avatarTraitsSchema = z.strictObject({
  eyes: z.enum(EYES),
  mouth: z.enum(MOUTHS),
  cheeks: z.enum(CHEEKS),
  topper: z.enum(TOPPERS),
  extra: z.enum(EXTRAS),
  /** Degrees. */
  tilt: z.number().int().min(-MAX_TILT).max(MAX_TILT),
  /** Half the distance between the eyes, in a 100-wide drawing. */
  eyeGap: z.number().int().min(MIN_EYE_GAP).max(MAX_EYE_GAP),
  /** Vertical centre of the eyes. */
  eyeY: z.number().int().min(MIN_EYE_Y).max(MAX_EYE_Y),
})
export type AvatarTraits = z.infer<typeof avatarTraitsSchema>

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193
const TWO_32 = 4_294_967_296
const CUSTOM_PREFIX = "custom-v1:"

/** A chosen face fits in the same column as the seeds we draw at random. */
export function customSeed(traits: AvatarTraits) {
  return CUSTOM_PREFIX + JSON.stringify(avatarTraitsSchema.parse(traits))
}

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
  if (seed.startsWith(CUSTOM_PREFIX)) {
    try {
      return avatarTraitsSchema.parse(
        JSON.parse(seed.slice(CUSTOM_PREFIX.length)),
      )
    } catch {
      // An unreadable seed still gets a stable face.
    }
  }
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
    eyeGap: MIN_EYE_GAP + Math.round(random() * (MAX_EYE_GAP - MIN_EYE_GAP)),
    eyeY: MIN_EYE_Y + Math.round(random() * (MAX_EYE_Y - MIN_EYE_Y)),
  }
}
