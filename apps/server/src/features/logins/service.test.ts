import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { LoginField } from "@edamame/shared/logins"
import { describe, expect, it } from "bun:test"

import { createDb } from "../../db/client"
import { runMigrations } from "../../db/migrate"
import { toLoginFields } from "./fields"
import { createLoginsRepository } from "./repository"
import { createLoginsService } from "./service"
import { createVault } from "./vault"

function tempDir() {
  return mkdtemp(join(tmpdir(), "edamame-test-"))
}

const LOGIN = {
  site: "example.com",
  fields: toLoginFields([{ label: "Password", kind: "password" }]),
  values: { password: "secret" },
}

describe("logins service", () => {
  it("drops a login that is not kept after a while", async () => {
    const db = createDb(":memory:")
    await runMigrations(db)
    const logins = createLoginsService({
      repo: createLoginsRepository(db),
      vault: createVault(await tempDir()),
      unsavedMs: 20,
    })
    await logins.store(LOGIN, false)
    expect(await logins.valueOf("example.com", "password")).toBe("secret")
    await Bun.sleep(40)
    expect(await logins.fieldsFor("example.com")).toBeUndefined()
  })

  it("says so when the key is no longer the one it was sealed with", async () => {
    const db = createDb(":memory:")
    await runMigrations(db)
    const repo = createLoginsRepository(db)
    const before = createLoginsService({
      repo,
      vault: createVault(await tempDir()),
    })
    await before.store(LOGIN, true)
    const vault = createVault(await tempDir())
    const after = createLoginsService({ repo, vault })
    await expect(after.valueOf("example.com", "password")).rejects.toThrow(
      "cannot be read any more",
    )
  })
})

describe("vault", () => {
  it("opens what it sealed, also after a restart, for that site only", async () => {
    const dir = await tempDir()
    const vault = createVault(dir)
    const [one, two] = await Promise.all([
      vault.seal("pässword", "a.com"),
      vault.seal("pässword", "a.com"),
    ])
    expect(one).not.toBe(two)
    expect(await createVault(dir).open(one, "a.com")).toBe("pässword")
    await expect(vault.open(one, "b.com")).rejects.toThrow()
  })
})

describe("toLoginFields", () => {
  it("gives every box its own key", () => {
    const fields = toLoginFields([
      { label: "User  name", kind: "text" },
      { label: "Code", kind: "text" },
      { label: "code", kind: "text" },
      { label: "密码", kind: "password" },
    ])
    expect(fields.map(({ key }) => key)).toEqual([
      "user-name",
      "code",
      "code-2",
      "field",
    ])
  })

  it("knows a secret by its name", () => {
    function kinds(kind: LoginField["kind"], labels: string[]) {
      const fields = labels.map((label) => ({ label, kind }))
      return [...new Set(toLoginFields(fields).map((field) => field.kind))]
    }
    expect(kinds("text", ["Your password", "Passphrase"])).toEqual(["password"])
    const codes = [
      ...["PIN", "Code", "Access code", "6-digit code", "One-time code"],
      ...["API token", "Client secret", "Recovery key", "Passcode"],
    ]
    expect(kinds("text", codes)).toEqual(["code"])
    const plain = ["Email", "Postal code", "Country code", "Shipping name"]
    expect(kinds("text", plain)).toEqual(["text"])
  })
})
