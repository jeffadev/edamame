import {
  countryName,
  DETAILS_FALLBACK_LABEL,
  type DetailsInput,
  detailsInputSchema,
  type SavedDetails,
} from "@edamame/shared/details"
import type { z } from "zod"

import { AppError, BadRequestError, NotFoundError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import { oneLine } from "../../lib/text"
import type { Vault } from "../logins/vault"
import { privateTexts } from "./private-texts"
import type { DetailsRepository } from "./repository"
import type { DetailsRow } from "./table"

const valuesSchema = detailsInputSchema.omit({ label: true })
/** For ones that cannot be read: still there to fill in again or delete. */
const NO_VALUES: z.infer<typeof valuesSchema> = {
  ...{ firstName: "", lastName: "", email: "", phone: "" },
  ...{ street: "", street2: "", postcode: "", city: "", region: "" },
  country: "",
}

function sealContext(id: string) {
  return `details:${id}`
}

/** What a pea may know: "Home (Leeds, United Kingdom)". */
export function describeDetails(details: DetailsInput) {
  const { label, city, region, country } = details
  const place = [city, region, countryName(country)].filter(Boolean).join(", ")
  return place ? `${label} (${place})` : label
}

/**
 * The user's names and addresses. `list` is for the user's own app, `choose`
 * for the screen, `textsToHide` for the pictures of it. Peas get
 * `describeDetails` and no more.
 */
export function createDetailsService({
  repo,
  vault,
}: {
  repo: DetailsRepository
  vault: Vault
}) {
  async function open({ id, label, sealed, createdAt, updatedAt }: DetailsRow) {
    try {
      const values: unknown = JSON.parse(
        await vault.open(sealed, sealContext(id)),
      )
      return {
        ...{ id, label, createdAt, updatedAt },
        ...valuesSchema.parse(values),
      } satisfies SavedDetails
    } catch {
      // The cause is dropped on purpose: it could quote what was inside.
      throw new AppError(
        422,
        "DETAILS_UNREADABLE",
        `The saved details "${label}" cannot be read any more. The user has to fill them in again in Settings, Keychain.`,
      )
    }
  }

  async function openOrBlank(row: DetailsRow): Promise<SavedDetails> {
    const { id, label, createdAt, updatedAt } = row
    return await open(row).catch(() => ({
      ...{ id, label, createdAt, updatedAt },
      ...NO_VALUES,
    }))
  }

  async function toRow(id: string, input: DetailsInput) {
    const clean = Object.fromEntries(
      Object.entries(input).map(([name, text]) => [name, oneLine(text)]),
    )
    const { label, ...values } = detailsInputSchema.parse(clean)
    return {
      label: label || DETAILS_FALLBACK_LABEL,
      sealed: await vault.seal(JSON.stringify(values), sealContext(id)),
      updatedAt: Date.now(),
    }
  }

  async function list(): Promise<SavedDetails[]> {
    return await Promise.all((await repo.list()).map(openOrBlank))
  }

  return {
    list,

    async add(input: DetailsInput): Promise<SavedDetails> {
      const id = newId()
      const values = await toRow(id, input)
      const row = { id, ...values, sites: [], createdAt: values.updatedAt }
      await repo.insert(row)
      return await open(row)
    },

    async update(id: string, input: DetailsInput): Promise<SavedDetails> {
      const row = await repo.update(id, await toRow(id, input))
      if (!row) {
        throw new NotFoundError("Those details")
      }
      return await open(row)
    },

    async remove(id: string) {
      if (!(await repo.remove(id))) {
        throw new NotFoundError("Those details")
      }
    },

    /** By label, else the ones saved first. Undefined when there are none. */
    async choose(label?: string): Promise<SavedDetails | undefined> {
      const rows = await repo.list()
      const [usual] = rows
      if (label === undefined || !usual) {
        return usual && (await open(usual))
      }
      const wanted = label.trim().toLowerCase()
      const found = rows.find((each) => each.label.toLowerCase() === wanted)
      if (!found) {
        const all = await list()
        throw new BadRequestError(
          `There are no details called "${label}", only: ${all.map(describeDetails).join("; ")}`,
        )
      }
      return await open(found)
    },

    /** Call before they go into a page, so that no picture is too early. */
    async markUsed(id: string, site: string) {
      const row = (await repo.list()).find((each) => each.id === id)
      if (row && !row.sites.includes(site)) {
        await repo.update(id, { sites: [...row.sites, site] })
      }
    },

    /** What to hide in pictures of the screen, by site. */
    async textsToHide(): Promise<Record<string, string[]>> {
      const found: Record<string, string[]> = {}
      for (const row of (await repo.list()).filter((each) => each.sites[0])) {
        const texts = privateTexts(await openOrBlank(row))
        for (const site of row.sites) {
          found[site] = [...(found[site] ?? []), ...texts]
        }
      }
      return found
    },
  }
}

export type DetailsService = ReturnType<typeof createDetailsService>
