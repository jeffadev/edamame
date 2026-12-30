import { readFileSync } from "node:fs"
import { join } from "node:path"

/** What a release writes, and what a deploy from a clone writes. */
const RELEASE_FILE = "VERSION"
const CLONE_FILE = ".deployed-version"
const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?![\d.])/

export interface Installed {
  /** Without the "v", like "0.2.0". */
  version: string
  /** It came as a release, so `edamame update` installs the next one. */
  isRelease: boolean
}

/** "v0.2.0", and also "v0.2.0-3-gabc123" of a clone a few commits later. */
function parse(name: string) {
  const [, ...parts] = VERSION_PATTERN.exec(name.trim()) ?? []
  return parts.length === 3 ? parts.map(Number) : null
}

/** Null: that is not what a release is called. */
export function plainVersion(name: string) {
  return parse(name)?.join(".") ?? null
}

export function isNewer(candidate: string, than: string) {
  const [ours, theirs] = [parse(than), parse(candidate)]
  if (!ours || !theirs) {
    return false
  }
  for (const [index, part] of theirs.entries()) {
    const own = ours[index] ?? 0
    if (part !== own) {
      return part > own
    }
  }
  return false
}

function read(path: string) {
  try {
    return plainVersion(readFileSync(path, "utf8"))
  } catch {
    return null
  }
}

/** Which edamame is in this folder. Null in a clone that was never deployed. */
export function installedVersion(root: string): Installed | null {
  const release = read(join(root, RELEASE_FILE))
  if (release !== null) {
    return { version: release, isRelease: true }
  }
  const clone = read(join(root, CLONE_FILE))
  return clone === null ? null : { version: clone, isRelease: false }
}
