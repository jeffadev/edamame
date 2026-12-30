// Drives the real server through the real web app: log in, open the first
// pea (answering the first-run welcome if it shows), send a message, wait for
// the reply. Usage:
//   BASE_URL=http://127.0.0.1:7399 PASSCODE=peas OUT=/some/dir bun scripts/e2e-live.ts
import { launchBrowser } from "./browser.ts"

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:7327"
const PASSCODE = process.env.PASSCODE ?? ""
const OUT = process.env.OUT ?? "."
const USER_NAME = process.env.USER_NAME ?? "Sam"
const MESSAGE =
  process.env.MESSAGE ??
  "hey! run `uname -m` on your computer and tell me what it says. also remember my favourite snack is edamame."

const browser = await launchBrowser()
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const page = await context.newPage()
const problems: string[] = []
page.on("console", (m) => {
  if (m.type() === "error") {
    problems.push(`console: ${m.text()}`)
  }
})
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`))
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("/api/bootstrap")) {
    problems.push(`http ${String(r.status())} ${r.url()}`)
  }
})

await page.goto(BASE_URL)
await page.getByLabel("Passcode").fill(PASSCODE)
await page.getByLabel("Let me in").click()
await page.waitForTimeout(2500)
const nameField = page.getByLabel("Your name")
if (await nameField.isVisible()) {
  await page.screenshot({ path: `${OUT}/live-0-welcome.png` })
  await nameField.fill(USER_NAME)
  await page.getByLabel("That’s me").click()
  await page.waitForTimeout(2000)
}
await page.screenshot({ path: `${OUT}/live-1-list.png` })

const row = page.locator('a[href^="/p/"]').first()
await row.click()
await page.waitForTimeout(1500)
const box = page.locator("textarea").first()
await box.fill(MESSAGE)
await page.getByLabel("Send").click()
await page.waitForTimeout(4000)
await page.screenshot({ path: `${OUT}/live-2-mid.png` })
// Wait for the turn to finish: the stop button goes away.
await page
  .locator('[aria-label^="Stop "]')
  .waitFor({ state: "detached", timeout: 180000 })
await page.waitForTimeout(1500)
await page.screenshot({ path: `${OUT}/live-3-done.png` })
const log = await page.locator('[role="log"]').innerText()
console.warn("--- thread text ---\n" + log.slice(-1500))
console.warn("--- problems ---\n" + (problems.join("\n") || "none"))
await browser.close()
