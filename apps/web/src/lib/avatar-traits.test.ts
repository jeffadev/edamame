import { render } from "@testing-library/react"
import { createElement } from "react"
import { describe, expect, it } from "vitest"

import { PeaAvatar } from "@/components/pea/pea-avatar"

import { avatarTraits, EYES, MOUTHS, TOPPERS } from "./avatar-traits"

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
