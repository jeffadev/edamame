import type { Release } from "@edamame/shared/updates"
import { z } from "zod"

import { plainVersion } from "./version"

const WAIT_MS = 15_000

const latestSchema = z.object({
  tag_name: z.string(),
  published_at: z.string().nullish(),
})

/** The newest release there is, whether or not it is newer than this one. */
export type FindLatest = () => Promise<Release | null>

/**
 * Asks GitHub for the latest release of a repository. The request says
 * nothing about this install: no id, no version, no cookie.
 */
export function createReleaseLookup(
  repo: string,
  fetcher: typeof fetch = fetch,
): FindLatest {
  let etag: string | null = null
  let known: Release | null = null

  return async function findLatest() {
    const response = await fetcher(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          accept: "application/vnd.github+json",
          "user-agent": "edamame",
          ...(etag === null ? {} : { "if-none-match": etag }),
        },
        signal: AbortSignal.timeout(WAIT_MS),
      },
    )
    // Unchanged since last time, which also does not count towards the limit.
    if (response.status === 304) {
      return known
    }
    // A repository without a release yet.
    if (response.status === 404) {
      return null
    }
    if (!response.ok) {
      throw new Error(`GitHub answered ${String(response.status)}`)
    }
    const { tag_name: tag, published_at: published } = latestSchema.parse(
      await response.json(),
    )
    const version = plainVersion(tag)
    etag = response.headers.get("etag")
    known =
      version === null
        ? null
        : {
            version,
            // Made here, so the page never opens an address that was sent to us.
            url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`,
            publishedAt: published ? Date.parse(published) || null : null,
          }
    return known
  }
}
