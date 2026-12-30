import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

import { launchBrowser } from "./browser.ts"

const ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
]

/** Draws public/icon.svg at every size the manifest and iOS want. */
async function makeIcons() {
  const publicDir = resolve(import.meta.dirname, "../public")
  const svg = await readFile(resolve(publicDir, "icon.svg"), "utf8")
  const browser = await launchBrowser()
  for (const { file, size } of ICONS) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
    })
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`,
    )
    await page.screenshot({ path: resolve(publicDir, file) })
    await page.close()
  }
  await browser.close()
}

await makeIcons()
