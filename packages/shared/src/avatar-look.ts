import { z } from "zod"

import {
  avatarTraits,
  avatarTraitsSchema,
  customSeed,
} from "./avatar-traits.ts"
import { peaSchema } from "./peas.ts"

/** The two stored values a pea is drawn from. */
export interface Look {
  avatarSeed: string
  hue: number
}

export const lookInputSchema = z.strictObject({
  hue: peaSchema.shape.hue,
  traits: avatarTraitsSchema,
})
export type LookInput = z.infer<typeof lookInputSchema>

/** Keep the original seed when only the colour changed. */
export function customLook(current: Look, input: LookInput): Look {
  const seed = customSeed(input.traits)
  const sameFace = seed === customSeed(avatarTraits(current.avatarSeed))
  return { avatarSeed: sameFace ? current.avatarSeed : seed, hue: input.hue }
}

/**
 * The colours peas get: red, orange, yellow, lime, green, teal, cyan, blue,
 * indigo, purple, magenta, pink. Each is about one equal step from the next to
 * the eye, which plain hue numbers are not: everything from 90 to 150 is green.
 * Twelve is also about all that read as different colours in a list.
 */
export const PEA_HUES = [
  0, 25, 48, 78, 120, 160, 187, 215, 245, 275, 302, 332,
] as const
const HUES = 360
/** Of the widest distance on offer, how much will do. Leaves room for luck. */
const FAR_ENOUGH = 0.5
const SEEDS_TO_TRY = 40

/** Where a hue is on the circle of steps. */
function toStep(hue: number) {
  const index = PEA_HUES.findLastIndex((stop) => stop <= hue)
  const from = PEA_HUES[index] ?? 0
  const to = PEA_HUES[index + 1] ?? HUES
  return index + (hue - from) / (to - from)
}

/** How far apart two hues look, in steps. One is a clearly different colour. */
export function hueDistance(one: number, other: number) {
  const apart = Math.abs(toStep(one) - toStep(other))
  return Math.min(apart, PEA_HUES.length - apart)
}

/**
 * A colour no other pea has. Peas from before this rule can have any hue, and
 * there can be more peas than colours: with no colour free, it is the middle
 * of the widest gap. `current` is the pea's own hue, left behind if possible.
 */
export function pickHue(others: number[], current?: number) {
  function roomAt(hue: number) {
    return Math.min(
      PEA_HUES.length,
      ...others.map((other) => hueDistance(hue, other)),
    )
  }
  const free = PEA_HUES.filter((hue) => roomAt(hue) >= 1)
  if (free.length === 0) {
    const all = Array.from({ length: HUES }, (_, hue) => hue)
    return all.reduce((best, hue) => (roomAt(hue) > roomAt(best) ? hue : best))
  }
  const fresh = free.filter(
    (hue) => current === undefined || hueDistance(hue, current) >= 1,
  )
  const choices = fresh.length > 0 ? fresh : free
  const widest = Math.max(...choices.map(roomAt))
  const far = choices.filter((hue) => roomAt(hue) >= widest * FAR_ENOUGH)
  return far[Math.floor(Math.random() * far.length)] ?? 0
}

/**
 * How much two faces look alike in a list, 0 to 8. What sits on top of the
 * head shows most; cheeks, tilt and spacing hardly do.
 */
export function faceLikeness(one: string, other: string) {
  const a = avatarTraits(one)
  const b = avatarTraits(other)
  return (
    (a.topper === b.topper ? 3 : 0) +
    (a.eyes === b.eyes ? 2 : 0) +
    (a.extra === b.extra && a.extra !== "none" ? 2 : 0) +
    (a.mouth === b.mouth ? 1 : 0)
  )
}

/** Of a handful of seeds, the one whose closest double is least like it. */
function pickSeed(taken: string[], makeSeed: () => string) {
  const tries = Array.from({ length: SEEDS_TO_TRY }, () => {
    const seed = makeSeed()
    const likeness = Math.max(
      0,
      ...taken.map((other) => faceLikeness(seed, other)),
    )
    return { seed, likeness }
  })
  return tries.reduce((best, next) =>
    next.likeness < best.likeness ? next : best,
  ).seed
}

/**
 * A look that is easy to tell from the other peas'. For a pea that has one
 * already, give it as `current`, so that it visibly changes.
 */
export function pickLook(
  others: Look[],
  makeSeed: () => string,
  current?: Look,
): Look {
  const faces = current ? [...others, current] : others
  return {
    avatarSeed: pickSeed(
      faces.map((look) => look.avatarSeed),
      makeSeed,
    ),
    hue: pickHue(
      others.map((look) => look.hue),
      current?.hue,
    ),
  }
}
