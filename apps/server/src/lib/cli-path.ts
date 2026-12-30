import { delimiter, dirname } from "node:path"

const LINUX_PATH = "/usr/local/bin:/usr/bin:/bin"
/** On a Mac also Homebrew: a CLI installed with npm needs its Node. */
const MAC_PATH = `/opt/homebrew/bin:${LINUX_PATH}`

/** The PATH an AI CLI gets: our own Bun, and the system. */
export function cliPath(platform: NodeJS.Platform = process.platform) {
  const system = platform === "darwin" ? MAC_PATH : LINUX_PATH
  return [dirname(process.execPath), system].join(delimiter)
}
