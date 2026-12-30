import type { SavedLogin } from "@edamame/shared/logins"

/** About a phone screen of rows. Fewer than this are quicker to look over. */
export const SEARCH_FROM = 8

/** The logins whose site has `query` in it, by site name. */
export function findLogins(logins: SavedLogin[], query: string) {
  const needle = query.trim().toLowerCase()
  return logins
    .filter(({ site }) => site.toLowerCase().includes(needle))
    .sort((a, b) => a.site.localeCompare(b.site))
}
