import type { Pea } from "@edamame/shared/peas"

import { AppError, BadRequestError } from "../../lib/errors"

type Named = Pick<Pea, "id" | "name" | "slug">

/** By name, or by folder name when that says more. */
export function matchPeas<Item extends Named>(peas: Item[], wanted: string) {
  const text = wanted.trim().replace(/^@/, "")
  const name = text.toLowerCase()
  const named = peas.filter((pea) => pea.name.toLowerCase() === name)
  if (named.length === 1) {
    return named
  }
  const [bySlug] = (named.length ? named : peas).filter(
    (pea) => pea.slug === (named.length ? text : name),
  )
  return bySlug ? [bySlug] : named
}

/** The one pea among these that somebody means, if that is clear. */
function pickOne<Item extends Named>(peas: Item[], wanted: string) {
  const [found, ...more] = matchPeas(peas, wanted)
  if (found && more.length > 0) {
    const slugs = [found, ...more].map((pea) => pea.slug).join(", ")
    throw new BadRequestError(
      `There is more than one ${found.name}. Use a folder name instead: ${slugs}.`,
    )
  }
  return found
}

/** The pea somebody means, the one asking included. */
export function pickPea<Item extends Named>(all: Item[], wanted: string) {
  const found = pickOne(all, wanted)
  if (found) {
    return found
  }
  const names = all.map((pea) => pea.name).join(", ")
  throw new AppError(
    404,
    "NOT_FOUND",
    `There is no pea called ${wanted}. There is: ${names}.`,
  )
}

/** The other pea somebody means. Throws with a hint when that is not clear. */
export function pickOtherPea<Item extends Named>(
  all: Item[],
  selfId: string,
  wanted: string,
) {
  const others = all.filter((pea) => pea.id !== selfId)
  const found = pickOne(others, wanted)
  if (found) {
    return found
  }
  if (matchPeas(all, wanted).length > 0) {
    throw new BadRequestError("That is you. Name another pea.")
  }
  const names = others.map((pea) => pea.name).join(", ")
  throw new AppError(
    404,
    "NOT_FOUND",
    names
      ? `There is no pea called ${wanted}. There is: ${names}.`
      : "There are no other peas.",
  )
}
