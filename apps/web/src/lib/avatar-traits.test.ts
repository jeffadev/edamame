import {
  avatarTraits,
  EYES,
  MOUTHS,
  TOPPERS,
} from "@edamame/shared/avatar-traits"
import { render } from "@testing-library/react"
import { createElement } from "react"
import { describe, expect, it } from "vitest"

import { PeaAvatar } from "@/components/pea/pea-avatar"

const SEEDS = Array.from({ length: 300 }, (_, index) => `seed-${String(index)}`)

function draw(seed: string, hue: number) {
  return render(createElement(PeaAvatar, { seed, hue })).container.innerHTML
}

describe("avatarTraits", () => {
  it("always gives a seed the same face", () => {
    for (const seed of SEEDS) {
      expect(avatarTraits(seed)).toEqual(avatarTraits(seed))
    }
  })

  it("never changes: peas already out there keep their faces", () => {
    expect([avatarTraits("mabel"), avatarTraits("otis")]).toMatchSnapshot()
  })

  it.each([
    ["mabel-37", "tall smile blush leaf none 5 17 55"],
    ["otis-16", "happy grin blush leaf glasses -6 16 56"],
    ["ines-13", "dots grin blush bow none -2 16 54"],
    ["door-4", "tall grin round sprout none 5 14 57"],
    [
      "019b7c5e-3c1a-7f2e-9d4b-6a1f0c8e2b57",
      "tall tongue blush leaf brows 1 13 55",
    ],
  ])("keeps the face of %s", (seed, face) => {
    expect(Object.values(avatarTraits(seed)).join(" ")).toBe(face)
  })

  it("uses every look across many seeds", () => {
    const all = SEEDS.map(avatarTraits)
    expect(new Set(all.map((traits) => traits.eyes)).size).toBe(EYES.length)
    expect(new Set(all.map((traits) => traits.mouth)).size).toBe(MOUTHS.length)
    expect(new Set(all.map((traits) => traits.topper)).size).toBe(
      TOPPERS.length,
    )
  })
})

describe("PeaAvatar", () => {
  it("draws the same markup for the same seed and hue, and not otherwise", () => {
    expect(draw("mabel", 96)).toBe(draw("mabel", 96))
    expect(draw("mabel", 96)).not.toBe(draw("mabel", 200))
    expect(draw("mabel", 96)).not.toBe(draw("otis", 96))
  })
})
