import {
  faceLikeness,
  hueDistance,
  type Look,
  PEA_HUES,
  pickHue,
  pickLook,
} from "@edamame/shared/avatar-look"
import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { newId } from "../../lib/ids"
import { createTestApp } from "../../test/app"
import { createPeasRepository } from "./repository"

const ROUNDS = 50

function grow(count: number) {
  const looks: Look[] = []
  for (let index = 0; index < count; index++) {
    looks.push(pickLook(looks, newId))
  }
  return looks
}

function pairs<Result>(looks: Look[], compare: (a: Look, b: Look) => Result) {
  return looks.flatMap((look, index) =>
    looks.slice(index + 1).map((other) => compare(look, other)),
  )
}

function apart(a: Look, b: Look) {
  return hueDistance(a.hue, b.hue)
}

function alike(a: Look, b: Look) {
  return faceLikeness(a.avatarSeed, b.avatarSeed)
}

describe("a pea's colour", () => {
  it("is never one another pea has, up to twelve peas", () => {
    for (let round = 0; round < ROUNDS; round++) {
      // Twelve in a row: every count below that is checked on the way.
      expect(Math.min(...pairs(grow(12), apart))).toBeGreaterThanOrEqual(1)
    }
  })

  it("takes the widest gap when there are more peas than colours", () => {
    const hue = pickHue([...PEA_HUES])
    const room = PEA_HUES.map((other) => hueDistance(hue, other))
    expect(Math.min(...room)).toBeCloseTo(0.5, 1)
  })

  it("stays clear of peas with any old hue", () => {
    for (let round = 0; round < ROUNDS; round++) {
      const others = Array.from({ length: 5 }, () =>
        Math.floor(Math.random() * 360),
      )
      const hue = pickHue(others)
      const room = others.map((other) => hueDistance(hue, other))
      expect(Math.min(...room)).toBeGreaterThanOrEqual(1)
    }
  })

  it("is no more often blue than anything else", () => {
    const first = Array.from({ length: 2400 }, () => pickHue([]))
    for (const hue of PEA_HUES) {
      const share = first.filter((other) => other === hue).length / 2400
      expect(share).toBeGreaterThan(0.04)
      expect(share).toBeLessThan(0.14)
    }
  })

  it("leaves the old one behind, unless it is the only one free", () => {
    for (let round = 0; round < ROUNDS; round++) {
      expect(hueDistance(pickHue([0], 215), 215)).toBeGreaterThanOrEqual(1)
    }
    const others = PEA_HUES.filter((hue) => hue !== 215)
    expect(pickHue(others, 215)).toBe(215)
  })
})

describe("a pea's face", () => {
  it("shares at most what is on its head with another's", () => {
    for (let round = 0; round < ROUNDS; round++) {
      expect(Math.max(...pairs(grow(12), alike))).toBeLessThanOrEqual(3)
    }
  })

  it("changes with a new look", () => {
    for (let round = 0; round < ROUNDS; round++) {
      const [current, ...others] = grow(6)
      if (current) {
        const next = pickLook(others, newId, current)
        expect(alike(next, current)).toBeLessThanOrEqual(3)
      }
    }
  })
})

describe("looks on the server", () => {
  it("gives new peas a colour each, also when made at once", async () => {
    const t = await createTestApp()
    await Promise.all(Array.from({ length: 6 }, () => t.sprout()))
    const looks = await t.read<Pea[]>(API.peas)
    expect(looks).toHaveLength(6)
    expect(Math.min(...pairs(looks, apart))).toBeGreaterThanOrEqual(1)
  })

  it("fixes two that look the same with one press, and tells everyone", async () => {
    const t = await createTestApp()
    const mabel = await t.sprout()
    const otis = await t.sprout()
    // As old peas can be: nothing but a new look may change them.
    await createPeasRepository(t.db).update(otis.id, {
      avatarSeed: mabel.avatarSeed,
      hue: mabel.hue,
    })
    t.events.length = 0
    const response = await t.call("POST", API.peaLook(otis.id))
    expect(response.status).toBe(200)
    const after = (await response.json()) as Pea
    expect(apart(after, mabel)).toBeGreaterThanOrEqual(1)
    expect(alike(after, mabel)).toBeLessThanOrEqual(3)
    expect(after.name).toBe(otis.name)
    expect(t.events).toContainEqual({ type: "pea.updated", pea: after })
    expect(await t.read<Pea>(API.pea(mabel.id))).toMatchObject({
      avatarSeed: mabel.avatarSeed,
      hue: mabel.hue,
    })
  })

  it("keeps two refreshes at once from landing on one colour", async () => {
    const t = await createTestApp()
    const made = [await t.sprout(), await t.sprout(), await t.sprout()]
    await Promise.all(made.map(({ id }) => t.call("POST", API.peaLook(id))))
    const looks = await t.read<Pea[]>(API.peas)
    expect(Math.min(...pairs(looks, apart))).toBeGreaterThanOrEqual(1)
  })

  it("does not know a pea that is gone", async () => {
    const t = await createTestApp()
    expect((await t.call("POST", API.peaLook(newId()))).status).toBe(404)
  })
})
