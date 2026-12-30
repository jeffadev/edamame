import { globSync } from "node:fs"
import { homedir } from "node:os"

import { chromium } from "playwright-core"

const INSTALLED =
  ".cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell"

/** Uses a Chromium that's already on the machine; downloads nothing. */
export function launchBrowser() {
  const executablePath =
    process.env.CHROMIUM_PATH ??
    globSync(INSTALLED, { cwd: homedir() })
      .map((path) => `${homedir()}/${path}`)
      .at(-1)
  if (executablePath === undefined) {
    throw new Error(
      "No Chromium found. Run `bunx playwright-core install chromium-headless-shell`, or set CHROMIUM_PATH.",
    )
  }
  return chromium.launch({ executablePath })
}
