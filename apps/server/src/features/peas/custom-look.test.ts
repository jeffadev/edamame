import { faceLikeness, hueDistance } from "@edamame/shared/avatar-look"
import {
  type AvatarTraits,
  avatarTraits,
  avatarTraitsSchema,
  customSeed,
} from "@edamame/shared/avatar-traits"
import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { newId } from "../../lib/ids"
import { createTestApp } from "../../test/app"

const traits: AvatarTraits = {
  eyes: "wink",
  mouth: "grin",
  cheeks: "freckles",
  topper: "tendril",
  extra: "glasses",
  tilt: -7,
  eyeGap: 17,
  eyeY: 53,
}

describe("chosen faces", () => {
  it("reads a saved face and compares it with a generated one", () => {
    expect(avatarTraits(`custom-v1:${JSON.stringify(traits)}`)).toEqual(traits)
    const seed = "otis-16"
    const chosen = customSeed(avatarTraits(seed))
    expect(faceLikeness(chosen, seed)).toBe(8)
  })

  it("still draws a stable face if a saved seed is unreadable", () => {
    for (const seed of ["custom-v1:{", "custom-v1:{}", "custom-v1:null"]) {
      const face = avatarTraits(seed)
      expect(avatarTraitsSchema.safeParse(face).success).toBe(true)
      expect(avatarTraits(seed)).toEqual(face)
    }
  })
})

describe("choosing a look", () => {
  it("saves the chosen face and colour, tells everyone and leaves the session alone", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const before = await t.services.roster.require(pea.id)
    t.events.length = 0
    const response = await t.call("PUT", API.peaLook(pea.id), {
      hue: 359,
      traits,
    })
    expect(response.status).toBe(200)
    const after = (await response.json()) as Pea
    expect(avatarTraits(after.avatarSeed)).toEqual(traits)
    expect(after.hue).toBe(359)
    expect(await t.services.roster.require(pea.id)).toEqual({
      ...before,
      avatarSeed: after.avatarSeed,
      hue: after.hue,
      updatedAt: after.updatedAt,
    })
    expect(await t.read<Pea>(API.pea(pea.id))).toEqual(after)
    expect(t.events).toEqual([{ type: "pea.updated", pea: after }])
  })

  it("allows matching looks by hand, then picks a different one at random", async () => {
    const t = await createTestApp()
    const mabel = await t.sprout()
    const otis = await t.sprout()
    const input = {
      hue: 0,
      traits: { ...traits, tilt: 7, eyeGap: 12, eyeY: 57 },
    }
    for (const { id } of [mabel, otis]) {
      expect((await t.call("PUT", API.peaLook(id), input)).status).toBe(200)
    }
    const response = await t.call("POST", API.peaLook(otis.id))
    expect(response.status).toBe(200)
    const after = (await response.json()) as Pea
    const kept = await t.read<Pea>(API.pea(mabel.id))
    expect(kept.hue).toBe(input.hue)
    expect(avatarTraits(kept.avatarSeed)).toEqual(input.traits)
    expect(hueDistance(after.hue, kept.hue)).toBeGreaterThanOrEqual(1)
    expect(faceLikeness(after.avatarSeed, kept.avatarSeed)).toBeLessThanOrEqual(
      3,
    )
  })

  it("can change just the colour and keep the original seed", async () => {
    const t = await createTestApp()
    const pea = await t.sprout()
    const response = await t.call("PUT", API.peaLook(pea.id), {
      hue: (pea.hue + 1) % 360,
      traits: avatarTraits(pea.avatarSeed),
    })
    expect(response.status).toBe(200)
    const after = (await response.json()) as Pea
    expect(after.avatarSeed).toBe(pea.avatarSeed)
    expect(after.hue).not.toBe(pea.hue)
  })

  it("rejects invalid or incomplete choices without a write or event", async () => {
    const t = await createTestApp()
    const { id } = await t.sprout()
    const before = await t.read<Pea>(API.pea(id))
    t.events.length = 0
    for (const body of [
      { traits },
      { hue: 0 },
      { hue: 0, traits, avatarSeed: "arbitrary" },
      ...[-1, 360, 0.5, "20"].map((hue) => ({ hue, traits })),
      ...[
        { eyes: "other" },
        { mouth: "other" },
        { cheeks: null },
        { topper: "other" },
        { extra: undefined },
        { tilt: -8 },
        { tilt: 8 },
        { tilt: 0.5 },
        { eyeGap: 11 },
        { eyeGap: 18 },
        { eyeY: 52 },
        { eyeY: 58 },
        { unexpected: true },
      ].map((fields) => ({ hue: 0, traits: { ...traits, ...fields } })),
    ]) {
      expect((await t.call("PUT", API.peaLook(id), body)).status).toBe(400)
    }
    expect(await t.read<Pea>(API.pea(id))).toEqual(before)
    expect(t.events).toEqual([])
  })

  it("does not save a look for a pea that is gone", async () => {
    const t = await createTestApp()
    const response = await t.call("PUT", API.peaLook(newId()), {
      hue: 0,
      traits,
    })
    expect(response.status).toBe(404)
  })
})
