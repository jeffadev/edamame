// Run against dev:mock. jsdom can't tell us where the last message landed.
import { strict as assert } from "node:assert"

import { launchBrowser } from "./browser.ts"

const BASE = process.env.WEB_URL ?? "http://localhost:7328"
const PORTRAIT = { width: 402, height: 874 }
const LANDSCAPE = { width: 874, height: 402 }

const browser = await launchBrowser()
const page = await browser.newPage({
  viewport: PORTRAIT,
  isMobile: true,
  hasTouch: true,
})
const field = page.getByRole("textbox", { name: "Message Mabel" })
const messages = page.getByRole("log", { name: "Messages" })

/** On iOS innerHeight can match the visible height just during the event. */
async function resize(height: number) {
  await page.evaluate((height) => {
    const viewport = window.visualViewport
    if (!viewport) {
      throw new Error("Missing visual viewport")
    }
    const visible = { configurable: true, value: height }
    Object.defineProperty(viewport, "height", visible)
    Object.defineProperty(window, "innerHeight", visible)
    viewport.dispatchEvent(new Event("resize"))
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: document.documentElement.clientHeight,
    })
  }, height)
}

async function checkEnd(height: number) {
  // Give the composer and the padding it controls time to resize.
  await page.waitForFunction((height) => {
    const log = document.querySelector('[role="log"]')
    const last = log?.lastElementChild?.getBoundingClientRect()
    const chat = log?.closest("section")
    const bar = chat?.querySelector("textarea")?.closest(".blur-bar")
    const header = chat?.querySelector("header")
    if (!last || !bar || !header) {
      return false
    }
    const { top, bottom } = bar.getBoundingClientRect()
    return (
      Math.abs(bottom - height) < 1 &&
      // The thread leaves a 10px gap below the messages.
      Math.abs(top - last.bottom - 10) < 1 &&
      last.bottom > header.getBoundingClientRect().bottom
    )
  }, height)
}

try {
  await page.goto(`${BASE}/p/pea-mabel`)
  await page.addStyleTag({
    content: ":root:not([data-keyboard]) { --safe-bottom: 34px }",
  })
  await messages.waitFor()
  await checkEnd(PORTRAIT.height)
  await field.tap()
  await resize(471)
  await checkEnd(471)
  await field.fill("One\ntwo\nthree")
  await checkEnd(471)
  await page.setViewportSize(LANDSCAPE)
  await resize(130)
  await checkEnd(130)
  await page.setViewportSize(PORTRAIT)
  await resize(471)
  await checkEnd(471)
  await field.blur()
  await resize(PORTRAIT.height)
  await checkEnd(PORTRAIT.height)

  // Opening the keyboard while reading back should leave that place alone.
  const scroller = page
    .locator("section .scroll-area")
    .filter({ has: messages })
  const top = await scroller.evaluate((el) => {
    el.scrollTop -= 400
    return el.scrollTop
  })
  await field.tap()
  await resize(471)
  await page.waitForFunction(() => {
    const log = document.querySelector('[role="log"]')
    return log?.closest(".scroll-area")?.clientHeight === 471
  })
  assert.equal(await scroller.evaluate((el) => el.scrollTop), top)
  await scroller.evaluate((el) => {
    el.scrollTo(0, el.scrollHeight)
  })
  await checkEnd(471)
} finally {
  await browser.close()
}
