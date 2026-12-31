import { mkdtemp, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { SavedLogin } from "@edamame/shared/logins"
import { API } from "@edamame/shared/routes"
import type { Message } from "@edamame/shared/thread"
import { describe, expect, it, spyOn } from "bun:test"

import { AppError } from "../../lib/errors"
import { createTestApp } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"
import type { FocusedPage, LoginEntry } from "../computer/login-field"
import type { HiddenTexts } from "../computer/screen"

const SECRET = "hunter2-Zq9"
const USERNAME = "sam-the-gardener"
const VALUES = { email: USERNAME, password: SECRET }
const ASK = {
  reason: "I need to get into your mail",
  fields: [
    { label: "Email", kind: "text" },
    // Peas get this wrong; the server does not.
    { label: "Password", kind: "text" },
  ],
}

async function setup() {
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dataDir })
  const page: FocusedPage = { site: "mail.example.com", field: "text" }
  const typed: LoginEntry[] = []
  const refusal: { reason: string | null } = { reason: null }
  const { computer } = t.services
  const hidden: HiddenTexts[] = []
  computer.screenAction = (_pea, _turnId, _action, hide) => {
    hidden.push(hide)
    return Promise.resolve({ picture: PNG, note: "" })
  }
  computer.focusedPage = () => Promise.resolve({ ...page })
  computer.typeLogin = (_pea, _turnId, entry) => {
    if (refusal.reason !== null) {
      return Promise.reject(new AppError(422, "LOGIN_FIELD", refusal.reason))
    }
    typed.push(entry)
    return Promise.resolve()
  }
  const pea = await t.sprout()
  const usual = t.fake.script

  /** Has the pea call a tool, and returns what the thread shows of it. */
  async function use(name: string, input: Record<string, unknown>, times = 1) {
    t.fake.script = (request) => callTool(request, name, input, times)
    await t.send(pea.id, "go on")
    await t.idle(pea.id)
    t.fake.script = usual
    const items = await t.items(pea.id)
    const last = items.findLast((item) => item.type === "activity")
    if (last?.type !== "activity") {
      throw new Error("Expected an activity")
    }
    return last.activity
  }

  async function requests(): Promise<Message[]> {
    return (await t.items(pea.id)).flatMap((item) =>
      item.type === "message" && item.message.noteKind === "needs_login"
        ? [item.message]
        : [],
    )
  }

  async function ask(input: Record<string, unknown> = ASK) {
    await use("ask_for_login", input)
    const id = (await requests()).at(-1)?.id
    if (id === undefined) {
      throw new Error("Nobody was asked")
    }
    return id
  }

  async function fill(id: string, save: boolean, values: object = VALUES) {
    const response = await t.call("POST", API.loginFill(id), { values, save })
    await t.idle(pea.id)
    return response
  }

  return {
    ...t,
    ...{ pea, dataDir, page, typed, hidden, refusal },
    ...{ use, requests, ask, fill },
  }
}

describe("ask_for_login", () => {
  it("posts one form for the site the server saw", async () => {
    const t = await setup()
    const { title, outputPreview } = await t.use("ask_for_login", ASK, 2)
    expect(title).toBe("asked for a login")
    expect(outputPreview).toContain("[[silent]]")
    const found = await t.requests()
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      text: ASK.reason,
      helpDoneAt: null,
      login: {
        site: "mail.example.com",
        fields: [
          { key: "email", label: "Email", kind: "text" },
          { key: "password", label: "Password", kind: "password" },
        ],
        status: "waiting",
        saved: false,
        answeredAt: null,
      },
    })
  })

  it("does not ask for a login that is there, unless told to", async () => {
    const t = await setup()
    await t.fill(await t.ask(), false)
    const { outputPreview } = await t.use("ask_for_login", ASK)
    expect(outputPreview).toContain("already a login for mail.example.com")
    expect(outputPreview).toContain("Email, Password")
    expect(await t.requests()).toHaveLength(1)
    await t.use("ask_for_login", { ...ASK, replace: true })
    expect(await t.requests()).toHaveLength(2)
  })
})

describe("filling in a login", () => {
  it("never shows the values to anyone", async () => {
    const t = await setup()
    const errors = spyOn(console, "error").mockImplementation(() => undefined)
    const warnings = spyOn(console, "warn").mockImplementation(() => undefined)
    try {
      const id = await t.ask()
      const replies = [
        await t.fill(id, true, { password: SECRET }),
        await t.fill(id, true, { ...VALUES, [SECRET]: SECRET }),
        await t.fill(id, true, { ...VALUES, password: `${SECRET}\n` }),
        await t.fill(id, true, { ...VALUES, password: SECRET.repeat(50) }),
        await t.fill(id, true, { ...VALUES, email: [SECRET] }),
        await t.app.request(API.loginFill(id), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: `{"values":{"password":"${SECRET}"`,
        }),
      ]
      expect(replies.map(({ status }) => status)).toEqual(
        Array.from({ length: 6 }, () => 400),
      )
      const filled = await t.fill(id, true)
      expect(filled.status).toBe(200)
      const activity = await t.use("login_type", { field: "PASSWORD" })
      expect(activity).toMatchObject({
        title: "typed the password",
        status: "ok",
        input: { field: "PASSWORD" },
      })
      expect(activity.imageUrl).not.toBeNull()
      expect(t.typed).toEqual([
        { site: "mail.example.com", kind: "password", text: SECRET },
      ])
      t.refusal.reason = "No box has the keyboard: click into it first"
      const refused = await t.use("login_type", { field: "email" })
      expect(refused.outputPreview).toBe(t.refusal.reason)
      const listed = await t.use("login_list", {})
      expect(listed.outputPreview).toBe("mail.example.com: Email, Password")

      const seen = JSON.stringify([
        await Promise.all([...replies, filled].map((reply) => reply.text())),
        await t.items(t.pea.id),
        t.events,
        t.fake.turns.map(({ prompt, systemPrompt }) => [prompt, systemPrompt]),
        await t.services.computer.listCommands(undefined, 100),
        await t.read(API.logins),
        await t.db.run("select * from logins"),
        await t.db.run("select * from thread_items"),
        errors.mock.calls,
        warnings.mock.calls,
      ])
      expect(seen).toContain("filled in the login for mail.example.com")
      expect(seen).not.toContain(SECRET)
      expect(seen).not.toContain(USERNAME)
    } finally {
      errors.mockRestore()
      warnings.mockRestore()
    }
  })

  it("marks it filled, tells the pea, and takes one answer only", async () => {
    const t = await setup()
    const id = await t.ask()
    const turns = t.fake.turns.length
    const both = await Promise.all([t.fill(id, false), t.fill(id, false)])
    expect(both.map(({ status }) => status).sort()).toEqual([200, 409])
    expect((await t.requests())[0]?.login).toMatchObject({
      status: "filled",
      saved: false,
      answeredAt: expect.any(Number) as number,
    })
    expect(t.fake.turns).toHaveLength(turns + 1)
    expect(t.fake.turns.at(-1)?.prompt).toContain(
      "filled in the login for mail.example.com: Email, Password. Click into each box and enter it with login_type. It is not kept",
    )
    expect((await t.call("POST", API.loginDecline(id))).status).toBe(409)
    expect(await t.read<SavedLogin[]>(API.logins)).toEqual([])
  })

  it("tells the pea when the user would rather not", async () => {
    const t = await setup()
    const id = await t.ask()
    const response = await t.call("POST", API.loginDecline(id))
    expect(await response.json()).toMatchObject({
      message: { login: { status: "declined", saved: false } },
    })
    await t.idle(t.pea.id)
    expect(t.fake.turns.at(-1)?.prompt).toContain("chose not to fill in")
    expect((await t.fill(id, true)).status).toBe(409)
    expect((await t.fill("nope", true)).status).toBe(404)
  })
})

describe("login_type", () => {
  it("only enters what belongs to the site in front", async () => {
    const t = await setup()
    await t.fill(await t.ask(), false)
    const missing = await t.use("login_type", { field: "code" })
    expect(missing.outputPreview).toContain("only: Email, Password")
    t.page.site = "evil.example.com"
    const elsewhere = await t.use("login_type", { field: "password" })
    expect(elsewhere.outputPreview).toContain("no login for evil.example.com")
    expect(t.typed).toEqual([])
  })
})

describe("pictures for the model", () => {
  it.each([true, false])(
    "hide the names that were entered, but carry no secret (kept: %p)",
    async (save) => {
      const t = await setup()
      const id = await t.ask({
        ...ASK,
        fields: [...ASK.fields, { label: "PIN", kind: "text" }],
      })
      await t.fill(id, save, { ...VALUES, pin: "739164" })
      await t.use("screen_look", {})
      expect(t.hidden.at(-1)).toEqual({})
      // Even a failure may leave half of it on the page.
      t.refusal.reason = "Typing did not work"
      await t.use("login_type", { field: "email" })
      await t.use("screen_look", {})
      expect(t.hidden.at(-1)).toEqual({ "mail.example.com": [USERNAME] })
    },
  )

  it("stop hiding a login that is gone", async () => {
    const t = await setup()
    await t.fill(await t.ask(), true)
    await t.use("login_type", { field: "email" })
    expect(t.hidden.at(-1)).toEqual({ "mail.example.com": [USERNAME] })
    const [saved] = await t.read<SavedLogin[]>(API.logins)
    await t.call("DELETE", API.savedLogin(saved?.id ?? ""))
    await t.use("screen_look", {})
    expect(t.hidden.at(-1)).toEqual({})
  })

  it("treat what goes into a password box as a password", async () => {
    const t = await setup()
    await t.fill(await t.ask(), false)
    t.page.field = "password"
    await t.use("login_type", { field: "email" })
    expect(t.typed.at(-1)?.kind).toBe("password")
  })
})

describe("saved logins", () => {
  it("keeps one per site and forgets it when deleted", async () => {
    const t = await setup()
    await t.fill(await t.ask(), true)
    const [first] = await t.read<SavedLogin[]>(API.logins)
    expect(first).toMatchObject({ site: "mail.example.com", lastUsedAt: null })
    const { mode } = await stat(join(t.dataDir, "vault.key"))
    expect(mode & 0o777).toBe(0o600)

    const again = await t.ask({ ...ASK, replace: true })
    await t.fill(again, true, { ...VALUES, password: "new-one" })
    await t.use("login_type", { field: "password" })
    expect(t.typed.at(-1)?.text).toBe("new-one")
    const saved = await t.read<SavedLogin[]>(API.logins)
    expect(saved).toHaveLength(1)
    expect(saved[0]?.id).toBe(first?.id ?? "")
    expect(saved[0]?.lastUsedAt).toBeNumber()

    const path = API.savedLogin(first?.id ?? "")
    expect((await t.call("DELETE", path)).status).toBe(204)
    expect((await t.call("DELETE", path)).status).toBe(404)
    const { outputPreview } = await t.use("login_list", {})
    expect(outputPreview).toBe("There are no logins yet.")
  })
})
