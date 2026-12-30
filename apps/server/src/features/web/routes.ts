import { join, normalize } from "node:path"

import { type Context, Hono } from "hono"

import { NotFoundError } from "../../lib/errors"

const HASHED_ASSETS = "/assets/"
/** Unknown paths here are errors, never the web app. */
const SERVER_PATH_PATTERN = /^\/(api|proxy)(\/|$)/
const FILE_EXTENSION_PATTERN = /\.[a-z0-9]+$/i

function readPath(raw: string) {
  try {
    return normalize(decodeURIComponent(raw))
  } catch {
    return null
  }
}

/**
 * The built web app, looked up on each request so that building it does not
 * need a server restart. Unknown paths get index.html: the app routes itself.
 */
export function createWebRoutes(webDist: string) {
  async function serve(c: Context) {
    const path = readPath(c.req.path)
    if (path === null || SERVER_PATH_PATTERN.test(path)) {
      throw new NotFoundError("Route")
    }
    const file = Bun.file(join(webDist, path === "/" ? "index.html" : path))
    if (path.startsWith("/") && (await file.exists())) {
      const cache = path.startsWith(HASHED_ASSETS)
        ? "public, max-age=31536000, immutable"
        : "no-cache"
      return new Response(file, { headers: { "cache-control": cache } })
    }
    const index = Bun.file(join(webDist, "index.html"))
    if (FILE_EXTENSION_PATTERN.test(path) || !(await index.exists())) {
      throw new NotFoundError("Page")
    }
    return new Response(index, { headers: { "cache-control": "no-cache" } })
  }
  return new Hono().get("/*", serve)
}
