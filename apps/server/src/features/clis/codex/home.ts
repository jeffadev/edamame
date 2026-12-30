import { mkdir, rename, rm, symlink, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { delimiter, dirname, join } from "node:path"

import type { Config } from "../../../env"
import { newId } from "../../../lib/ids"
import { codexConfig, KEY_VARIABLE, tameCatalog } from "./config"

const SYSTEM_PATH = "/usr/local/bin:/usr/bin:/bin"
const RUN_TIMEOUT_MS = 20_000

export type CodexConfig = Pick<Config, "codexBin" | "dataDir" | "port">

/** Where `codex login` keeps the login of the user edamame runs as. */
function loginFile() {
  return join(homedir(), ".codex", "auth.json")
}

/**
 * The whole environment a Codex child gets. Its home is a folder of ours, not
 * the user's: Codex looks for settings, skills and instructions in both.
 */
export function codexEnv(
  bin: string,
  home: string,
  key?: string,
): Record<string, string> {
  return {
    HOME: home,
    CODEX_HOME: home,
    // Installed with npm it is a script, with its Node in the same folder.
    PATH: [dirname(bin), SYSTEM_PATH].join(delimiter),
    // No environment to run commands or open files in, not even this one.
    CODEX_EXEC_SERVER_URL: "none",
    ...(key === undefined ? {} : { [KEY_VARIABLE]: key }),
  }
}

export async function runCodex(bin: string, home: string, args: string[]) {
  const child = Bun.spawn([bin, ...args], {
    env: codexEnv(bin, home),
    cwd: home,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    timeout: RUN_TIMEOUT_MS,
  })
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ])
  return { ok: (await child.exited) === 0, stdout, stderr }
}

/** Whole or not at all: another Codex may be reading the old one. */
async function replaceFile(path: string, content: string) {
  const draft = `${path}.${newId()}`
  await writeFile(draft, content, { mode: 0o600 })
  await rename(draft, path)
}

/**
 * The login is a link to the user's own file, never a copy. Codex writes a
 * renewed login through the link, and locks the real file while it does.
 */
async function linkLogin(home: string) {
  const draft = join(home, `auth.${newId()}`)
  await symlink(loginFile(), draft)
  await rename(draft, join(home, "auth.json"))
}

export function createHomes({ codexBin, dataDir, port }: CodexConfig) {
  const root = join(dataDir, "codex")
  const pathOf = (name: string) => join(root, name)

  return {
    /** Makes the home if needed. Enough for a look at the login. */
    async open(name: string) {
      const home = pathOf(name)
      await mkdir(join(home, "work"), { recursive: true, mode: 0o700 })
      await linkLogin(home)
      return home
    },

    /** Settings for the Codex that is installed now: it may update itself. */
    async configure(home: string) {
      const { ok, stdout, stderr } = await runCodex(codexBin, home, [
        "debug",
        "models",
        "--bundled",
      ])
      if (!ok) {
        throw new Error(`Codex did not list its models: ${stderr}`)
      }
      const catalog = tameCatalog(stdout)
      const catalogPath = join(home, "models.json")
      await replaceFile(catalogPath, JSON.stringify(catalog))
      await replaceFile(
        join(home, "config.toml"),
        codexConfig({ port, catalogPath }),
      )
      return { models: catalog.models.map(({ slug }) => slug) }
    },

    remove: (name: string) =>
      rm(pathOf(name), { recursive: true, force: true }),
  }
}

export type Homes = ReturnType<typeof createHomes>
