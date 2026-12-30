import { mkdir, readFile } from "node:fs/promises"
import { resolve } from "node:path"

import type { Page } from "playwright-core"

import { launchBrowser } from "./browser.ts"

const BASE = process.env.WEB_URL ?? "http://localhost:7328"
const OUT_DIR = resolve(import.meta.dirname, "../screenshots")

const DEVICES = {
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  desktop: { viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 },
} as const

type Device = keyof typeof DEVICES
type Shoot = (name: string) => Promise<void>

async function openMabel(page: Page) {
  await page.getByRole("link", { name: /Mabel/ }).first().click()
  await page.getByRole("textbox", { name: "Message Mabel" }).waitFor()
  await page.waitForTimeout(700)
}

async function send(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Message Mabel" }).fill(text)
  await page.getByRole("button", { name: "Send", exact: true }).click()
}

async function untilDone(page: Page) {
  await page.getByRole("button", { name: "Stop Mabel" }).waitFor({
    state: "detached",
  })
}

async function threadShots(page: Page, shoot: Shoot) {
  await openMabel(page)
  await shoot("thread")
  await send(page, "can you rename my scans by date?")
  await page.waitForTimeout(900)
  await shoot("thread-typing")
  await page.getByText("running ls ~/scans").waitFor()
  await page.waitForTimeout(500)
  await shoot("thread-activity")
  await page.getByText("the last one is", { exact: false }).last().waitFor()
  await shoot("thread-streaming")
  await untilDone(page)
  await page.getByText("ran 2 commands").click()
  await page.waitForTimeout(800)
  await shoot("activity-sheet")
  await page.getByRole("button", { name: "Done" }).click()
  await page.waitForTimeout(600)
  await send(page, "lovely. two seats for a film tonight?")
  await page.getByText("used the computer").waitFor()
  await untilDone(page)
  await shoot("thread-screen-steps")
  await page.getByText("used the computer").click()
  await page.waitForTimeout(800)
  await shoot("activity-filmstrip")
  await page
    .getByRole("button", { name: /^View larger/ })
    .first()
    .click()
  await page.getByRole("button", { name: "Next" }).click()
  await page.waitForTimeout(300)
  await shoot("activity-picture")
  await page.getByRole("button", { name: "Close" }).click()
  await page.getByRole("button", { name: "Done" }).click()
  await page.waitForTimeout(600)
  await page.getByText("on the aisle", { exact: false }).last().dblclick()
  await page.waitForTimeout(500)
  await shoot("tapback")
  await page.getByRole("button", { name: "React ❤️" }).click()
  await page.waitForTimeout(600)
  await shoot("thread-reacted")
}

/** A pea at the screen, then one that's stuck and needs a hand. */
async function screenShots(page: Page, shoot: Shoot) {
  await visit(page, "/")
  await openMabel(page)
  await send(page, "two seats for a film tonight?")
  const signal = page.getByRole("button", { name: "See the screen" })
  await signal.waitFor()
  await page.waitForTimeout(600)
  await shoot("screen-signal")
  await signal.click()
  await page.waitForTimeout(1800)
  await shoot("screen-watch")
  await page.getByRole("button", { name: "Close the screen" }).click()
  await visit(page, "/p/pea-ines")
  await shoot("help-card")
  await page.getByRole("button", { name: "Open the screen" }).click()
  await page.waitForTimeout(1500)
  await shoot("screen-take-over")
  await page.getByRole("button", { name: "Hand back" }).click()
  await page.waitForTimeout(500)
  await shoot("screen-handed-back")
}

/** A pea that got its help, and now needs a login. */
async function loginShots(page: Page, shoot: Shoot) {
  await visit(page, "/p/pea-kofi")
  await shoot("login-card")
  await page.getByLabel("Card number").fill("your card number")
  await page.getByLabel("PIN", { exact: true }).fill("not a real pin")
  await page.waitForTimeout(300)
  await shoot("login-card-typed")
  await page.getByRole("button", { name: "Send", exact: true }).first().click()
  await page.getByText("Filled in").waitFor()
  await page.waitForTimeout(700)
  await shoot("login-card-filled")
}

async function settingsShots(page: Page, shoot: Shoot) {
  await visit(page, "/settings")
  await shoot("settings")
  await page
    .getByText("You never need to look", { exact: false })
    .scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await shoot("settings-behind-the-scenes")
  await page.getByRole("button", { name: "Restart" }).click()
  await page.waitForTimeout(500)
  await shoot("settings-restart")
  await page.getByRole("button", { name: "Not now" }).click()
  await page.waitForTimeout(400)
}

/** Settings to the keychain and back, then the keychain up close. */
async function keychainShots(page: Page, shoot: Shoot) {
  await visit(page, "/settings")
  await page.getByRole("link", { name: /^Keychain/ }).click()
  await page.getByText("allotments.example").waitFor()
  await page.waitForTimeout(500)
  await shoot("keychain")
  await page.getByText("wormery.example").scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await shoot("keychain-end")
  await page.getByRole("searchbox", { name: "Search your keychain" }).fill("se")
  await page.waitForTimeout(300)
  await shoot("keychain-search")
  await page.getByRole("button", { name: /^Delete the login/ }).click()
  await page.waitForTimeout(500)
  await shoot("keychain-delete")
  await page.getByRole("button", { name: "Keep" }).click()
  await page.waitForTimeout(400)
  await page.getByRole("link", { name: "Back to Settings" }).click()
  await page.getByRole("heading", { name: "Settings" }).waitFor()
  await visit(page, "/settings/keychain?no-logins")
  await shoot("keychain-empty")
}

async function cardShots(page: Page, shoot: Shoot) {
  await page.getByRole("button", { name: "Mabel, contact card" }).click()
  await page.waitForTimeout(1100)
  await shoot("contact-card")
  await page.getByText("Routines", { exact: true }).scrollIntoViewIfNeeded()
  await page.getByText("Fresh in mind").scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await shoot("contact-card-routines")
  await page.getByText("Compost Mabel").scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await shoot("contact-card-memory")
  await page.getByText("Compost Mabel").click()
  await page.waitForTimeout(500)
  await shoot("compost")
  await page.getByRole("button", { name: "Keep" }).click()
  await page.waitForTimeout(400)
  await page.getByRole("button", { name: "Add a routine" }).click()
  await page.waitForTimeout(800)
  await shoot("routine-editor")
}

async function sproutShots(page: Page, shoot: Shoot) {
  await page.getByRole("button", { name: "Sprout a new pea" }).click()
  await page.waitForTimeout(900)
  await shoot("sprout")
  await page.getByRole("button", { name: "Surprise me" }).click()
  await page.getByText(/^Meet /).waitFor()
  await page.waitForTimeout(1300)
  await shoot("sprout-meet")
  await page.getByRole("button", { name: "Say hello" }).click()
  await page.waitForTimeout(4500)
  await shoot("sprout-hello")
}

/** A newer release: the button in the corner, its sheet, and the one to type. */
async function updateShots(page: Page, shoot: Shoot) {
  const button = page.getByRole("button", { name: "Update edamame" })
  await visit(page, "/?update")
  await shoot("update-button")
  await button.click()
  await page.waitForTimeout(800)
  await shoot("update-sheet")
  await visit(page, "/?update=manual")
  await button.click()
  await page.waitForTimeout(800)
  await shoot("update-manual")
}

async function visit(page: Page, path: string) {
  await page.goto(`${BASE}${path}`)
  await page.waitForTimeout(1600)
}

const FONT_DIR = resolve(import.meta.dirname, "../node_modules")
const FONTS = [
  {
    family: "Shot Sans",
    file: "@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2",
  },
  {
    family: "Shot Emoji",
    file: "@fontsource/noto-color-emoji/files/noto-color-emoji-emoji-400-normal.woff2",
  },
]

/**
 * The app uses system fonts, and this machine has neither San Francisco nor
 * colour emoji. Inter and Noto stand in, in screenshots only.
 */
async function standInFonts(page: Page) {
  const faces = await Promise.all(
    FONTS.map(async ({ family, file }) => {
      const data = await readFile(resolve(FONT_DIR, file), "base64")
      return `@font-face{font-family:"${family}";font-weight:100 900;src:url(data:font/woff2;base64,${data})}`
    }),
  )
  const css = `${faces.join("")}html,.font-heading{font-family:"Shot Sans","Shot Emoji",sans-serif!important}`
  await page.addInitScript((content) => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style")
      style.textContent = content
      document.head.append(style)
    })
  }, css)
}

async function everydayShots(page: Page, shoot: Shoot) {
  await visit(page, "/")
  await shoot("list")
  await page.getByRole("searchbox").fill("tomato")
  await page.waitForTimeout(700)
  await shoot("search")
  await page.getByRole("button", { name: "Clear search" }).click()
  await threadShots(page, shoot)
  await cardShots(page, shoot)
  await visit(page, "/")
  await sproutShots(page, shoot)
  await visit(page, "/usage")
  await shoot("usage")
  await screenShots(page, shoot)
  await loginShots(page, shoot)
  await updateShots(page, shoot)
}

/** Only the settings screens, for when nothing else changed. */
const IS_SETTINGS_ONLY = process.argv.includes("--settings")
/** Only the update button and its sheets. */
const IS_UPDATE_ONLY = process.argv.includes("--update")

async function shootDevice(device: Device) {
  const browser = await launchBrowser()
  const page = await browser.newPage(DEVICES[device])
  await standInFonts(page)
  page.on("pageerror", (error) => {
    console.error("Page error:", error)
  })
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      console.warn(message.text())
    }
  })
  const shoot: Shoot = async (name) => {
    await page.screenshot({ path: resolve(OUT_DIR, `${device}-${name}.png`) })
  }
  if (IS_UPDATE_ONLY) {
    await updateShots(page, shoot)
    await browser.close()
    return
  }
  if (!IS_SETTINGS_ONLY) {
    await everydayShots(page, shoot)
  }
  await keychainShots(page, shoot)
  await settingsShots(page, shoot)
  await page.getByText("Sign out").click()
  await page.getByLabel("Passcode").waitFor()
  await shoot("login")
  await visit(page, "/?welcome")
  await shoot("welcome")
  await browser.close()
}

await mkdir(OUT_DIR, { recursive: true })
await shootDevice("phone")
await shootDevice("desktop")
