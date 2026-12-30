import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "bun:test"

import { createDb } from "../../db/client"
import { runMigrations } from "../../db/migrate"
import { createVault } from "../logins/vault"
import { createDetailsRepository } from "./repository"
import { createDetailsService } from "./service"

const HOME = {
  ...{ label: "Home", firstName: "Sam", lastName: "Green" },
  ...{ email: "sam@example.com", phone: "", street: "12 Mill Lane" },
  ...{ street2: "", postcode: "LS1 4AB", city: "Leeds", region: "" },
  country: "GB" as const,
}

async function setup() {
  const db = createDb(":memory:")
  await runMigrations(db)
  const repo = createDetailsRepository(db)
  const dataDir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const details = createDetailsService({ repo, vault: createVault(dataDir) })
  return { repo, details, home: await details.add(HOME) }
}

describe("details service", () => {
  it("keeps the values sealed", async () => {
    const { repo } = await setup()
    expect(JSON.stringify(await repo.list())).not.toMatch(/Sam|Mill|LS1|Leeds/)
  })

  it("hides them only on sites where they were filled in", async () => {
    const { details, home } = await setup()
    expect(await details.textsToHide()).toEqual({})
    await details.markUsed(home.id, "shop.example")
    const texts = await details.textsToHide()
    expect(Object.keys(texts)).toEqual(["shop.example"])
    expect(texts["shop.example"]).toContain("12 Mill Lane")
  })

  it("shows ones that cannot be read as blank, to fill in again", async () => {
    const { repo, details, home } = await setup()
    await details.markUsed(home.id, "shop.example")
    await repo.update(home.id, { sealed: "AAAA" })
    expect(await details.list()).toMatchObject([
      { id: home.id, label: "Home", firstName: "", street: "" },
    ])
    expect(await details.textsToHide()).toEqual({ "shop.example": [] })
    expect(await details.choose().catch(String)).toContain("cannot be read")
    await details.update(home.id, HOME)
    expect(await details.choose()).toMatchObject(HOME)
  })
})
