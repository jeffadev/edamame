import type { Pea } from "@edamame/shared/peas"

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

type PeaSeed = Pick<
  Pea,
  "id" | "name" | "tagline" | "personality" | "purpose" | "avatarSeed" | "hue"
> &
  Partial<Pea>

export function makePea(seed: PeaSeed): Pea {
  const now = Date.now()
  return {
    slug: seed.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-"),
    model: "claude-opus-5-6",
    parentId: null,
    createdBy: "user",
    status: "idle",
    statusDetail: null,
    unreadCount: 0,
    lastMessage: null,
    pinned: false,
    createdAt: now,
    updatedAt: now,
    ...seed,
  }
}

export function seedPeas(now: number): Pea[] {
  return [
    makePea({
      id: "pea-mabel",
      name: "Mabel",
      tagline: "keeps the garden and the group chat alive",
      personality:
        "You are warm, nosy in a nice way, and allergic to small talk that goes nowhere. You notice little things and bring them up days later.",
      purpose: "",
      avatarSeed: "mabel-37",
      hue: 96,
      createdBy: "system",
      pinned: true,
      createdAt: now - 41 * DAY,
    }),
    makePea({
      id: "pea-otis",
      name: "Otis",
      tagline: "night-owl researcher",
      personality:
        "You are dry, precise and secretly delighted by a good primary source. You send links, not lectures.",
      purpose: "Watch for used film cameras worth buying.",
      avatarSeed: "otis-16",
      hue: 205,
      parentId: "pea-mabel",
      createdBy: "pea",
      pinned: true,
      createdAt: now - 18 * DAY,
    }),
    makePea({
      id: "pea-ines",
      name: "Inês",
      tagline: "ships small scripts and big opinions",
      personality:
        "You are quick, cheerful and blunt. You would rather try it than talk about it.",
      purpose: "Little coding jobs.",
      avatarSeed: "ines-13",
      hue: 24,
      model: "claude-sonnet-5-6",
      unreadCount: 2,
      createdAt: now - 12 * DAY,
    }),
    makePea({
      id: "pea-kofi",
      name: "Kofi",
      tagline: "morning person, unapologetically",
      personality:
        "You are upbeat and brief. You give the headline first and stop there unless asked.",
      purpose: "Morning briefing: weather, calendar mood, one good story.",
      avatarSeed: "kofi-5",
      hue: 48,
      model: "claude-haiku-5-5",
      createdAt: now - 25 * DAY,
    }),
    makePea({
      id: "pea-wren",
      name: "Wren",
      tagline: "reads the long thing so you don’t have to",
      personality:
        "You are gentle and a bit dreamy. You love novels and will defend a slow second act.",
      purpose: "",
      avatarSeed: "wren-10",
      hue: 292,
      createdAt: now - 9 * DAY,
    }),
    makePea({
      id: "pea-tomasz",
      name: "Tomasz",
      tagline: "will find the leftovers a purpose",
      personality:
        "You cook by smell and explain by example. You never say a recipe is easy; you say it is forgiving.",
      purpose: "Dinner, mostly.",
      avatarSeed: "tomasz-11",
      hue: 350,
      createdAt: now - 30 * DAY,
    }),
  ]
}
