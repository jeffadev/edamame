import { createHash } from "node:crypto"
import { readdir, readFile, writeFile } from "node:fs/promises"
import { join, relative, resolve, sep } from "node:path"

import ts from "typescript"
import type { Plugin } from "vite"

const WORKER_SOURCE = join(import.meta.dirname, "worker.ts")
/** Served from the root, so that it covers the whole app. */
export const WORKER_FILE = "sw.js"

async function listFiles(outDir: string) {
  const entries = await readdir(outDir, {
    recursive: true,
    withFileTypes: true,
  })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(outDir, join(entry.parentPath, entry.name)).split(sep).join("/"),
    )
    .filter((file) => file !== WORKER_FILE && !file.endsWith(".map"))
    .sort()
}

/**
 * Writes the service worker next to a finished build: the worker's code, told
 * which files make up this build. The build id is a hash of them all, so the
 * same build twice is the same worker and nobody is told of an update.
 */
export async function writeWorker(outDir: string) {
  const files = await listFiles(outDir)
  const source = await readFile(WORKER_SOURCE, "utf8")
  const hash = createHash("sha256").update(source)
  for (const file of files) {
    hash.update(`${file}\n`).update(await readFile(join(outDir, file)))
  }
  const build = hash.digest("hex").slice(0, 12)
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  })
  const head = [
    `const __BUILD__ = ${JSON.stringify(build)}`,
    `const __FILES__ = ${JSON.stringify(files.map((file) => `/${file}`))}`,
  ]
  await writeFile(
    join(outDir, WORKER_FILE),
    `${head.join("\n")}\n${outputText}`,
  )
  return { build, files }
}

export function serviceWorker(): Plugin {
  let outDir = ""
  return {
    name: "edamame-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      await writeWorker(outDir)
    },
  }
}
