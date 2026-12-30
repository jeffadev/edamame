import type { LoginField, SavedLogin } from "@edamame/shared/logins"
import { z } from "zod"

import { AppError, NotFoundError } from "../../lib/errors"
import { newId } from "../../lib/ids"
import type { LoginsRepository } from "./repository"
import type { Vault } from "./vault"

/** How long a login the user did not want to keep is remembered. */
export const UNSAVED_LOGIN_MINUTES = 30

/** Shorter ones are in half the words of a page. */
const HIDDEN_TEXT_MIN = 3

const valuesSchema = z.record(z.string(), z.string())

type LoginValues = z.infer<typeof valuesSchema>

export interface NewLogin {
  site: string
  fields: LoginField[]
  values: LoginValues
}

interface UnsavedLogin extends NewLogin {
  isUsed: boolean
  timer: ReturnType<typeof setTimeout>
}

export interface LoginsDeps {
  repo: LoginsRepository
  vault: Vault
  unsavedMs?: number
}

/** What a site may write on its pages: names and addresses, not secrets. */
function shownTexts({ fields, values }: Pick<NewLogin, "fields" | "values">) {
  return fields.flatMap(({ key, kind }) => {
    const text = values[key]?.trim() ?? ""
    return kind === "text" && text.length >= HIDDEN_TEXT_MIN ? [text] : []
  })
}

/**
 * The logins there are right now, one per site. Only `valueOf` and
 * `textsToHide` give values out, and those go to the screen and nowhere else.
 */
export function createLoginsService({
  repo,
  vault,
  unsavedMs = UNSAVED_LOGIN_MINUTES * 60_000,
}: LoginsDeps) {
  const unsaved = new Map<string, UnsavedLogin>()

  function forget(site: string) {
    clearTimeout(unsaved.get(site)?.timer)
    unsaved.delete(site)
  }

  async function openSealed(sealed: string, site: string) {
    try {
      return valuesSchema.parse(JSON.parse(await vault.open(sealed, site)))
    } catch {
      // The cause is dropped on purpose: it could quote what was inside.
      throw new AppError(
        422,
        "LOGIN_UNREADABLE",
        `The kept login for ${site} cannot be read any more. Ask for it again with replace.`,
      )
    }
  }

  return {
    list(): Promise<SavedLogin[]> {
      return repo.list()
    },

    async store(login: NewLogin, save: boolean) {
      const { site, fields, values } = login
      if (save) {
        const now = Date.now()
        await repo.save({
          id: newId(),
          site,
          fields,
          sealed: await vault.seal(JSON.stringify(values), site),
          createdAt: now,
          updatedAt: now,
          lastUsedAt: null,
        })
        forget(site)
        return
      }
      forget(site)
      const timer = setTimeout(() => {
        unsaved.delete(site)
      }, unsavedMs)
      timer.unref()
      unsaved.set(site, { ...login, timer, isUsed: false })
    },

    /** The boxes of the login for a site, if there is one. */
    async fieldsFor(site: string) {
      return unsaved.get(site)?.fields ?? (await repo.findBySite(site))?.fields
    },

    async valueOf(site: string, key: string) {
      let values = unsaved.get(site)?.values
      if (!values) {
        const row = await repo.findBySite(site)
        values = row && (await openSealed(row.sealed, site))
      }
      const value = values?.[key]
      if (value === undefined) {
        throw new NotFoundError(`A login for ${site}`)
      }
      return value
    },

    async markUsed(site: string) {
      const login = unsaved.get(site)
      if (login) {
        login.isUsed = true
      } else {
        await repo.touch(site, Date.now())
      }
    },

    /**
     * What to hide in pictures of the screen, by site: the names and addresses
     * that were entered there. Never a password or a code, which no site
     * writes on a page, so that they do not travel with every picture.
     */
    async textsToHide(): Promise<Record<string, string[]>> {
      const found: [string, string[]][] = []
      for (const { site, fields, sealed, lastUsedAt } of await repo.sealed()) {
        if (lastUsedAt !== null && !unsaved.has(site)) {
          // One that cannot be read cannot have been typed since, either.
          const values = await openSealed(sealed, site).catch(() => ({}))
          found.push([site, shownTexts({ fields, values })])
        }
      }
      for (const login of unsaved.values()) {
        if (login.isUsed) {
          found.push([login.site, shownTexts(login)])
        }
      }
      return Object.fromEntries(found.filter(([, texts]) => texts.length > 0))
    },

    /** Every site with a login right now, kept or not. */
    async available(): Promise<Pick<NewLogin, "site" | "fields">[]> {
      const saved = await repo.list()
      return [
        ...[...unsaved.values()].map(({ site, fields }) => ({ site, fields })),
        ...saved.filter(({ site }) => !unsaved.has(site)),
      ]
    },

    async remove(id: string) {
      const site = await repo.remove(id)
      if (site === undefined) {
        throw new NotFoundError("Login")
      }
      forget(site)
    },
  }
}

export type LoginsService = ReturnType<typeof createLoginsService>
