import { describe, expect, it } from "bun:test"

import { createScreenLease } from "./screen-lease"

const MABEL = { peaId: "m", name: "Mabel", turnId: "t1" }
const OTIS = { peaId: "o", name: "Otis", turnId: "t2" }

function setup(idleMs?: number) {
  const users: (string | null)[] = []
  const lease = createScreenLease((peaId) => users.push(peaId), idleMs)
  return { users, lease }
}

function done() {
  return Promise.resolve("done")
}

describe("screen lease", () => {
  it("lets one pea in at a time and names who has it", async () => {
    const { users, lease } = setup()
    expect(await lease.use(MABEL, done)).toBe("done")
    await lease.use(MABEL, done)
    await expect(lease.use(OTIS, done)).rejects.toThrow(
      "Mabel is using the screen",
    )
    lease.release(OTIS)
    await expect(lease.use(OTIS, done)).rejects.toThrow("Mabel")
    lease.release(MABEL)
    await lease.use(OTIS, done)
    lease.release(OTIS)
    expect(users).toEqual(["m", null, "o", null])
  })

  it("ends after an idle while, but not during a long action", async () => {
    const { users, lease } = setup(20)
    await lease.use(MABEL, async () => {
      await Bun.sleep(50)
    })
    expect(users).toEqual(["m"])
    await Bun.sleep(40)
    expect(users).toEqual(["m", null])
    await lease.use(OTIS, done)
    lease.release(OTIS)
  })

  it("stays with a pea that asked for help until its next turn ends", async () => {
    const { users, lease } = setup()
    await lease.use(MABEL, done)
    lease.keepForHelp(MABEL)
    lease.release(MABEL)
    await expect(lease.use(OTIS, done)).rejects.toThrow("Mabel")
    const next = { ...MABEL, turnId: "t3" }
    await lease.use(next, done)
    lease.release(next)
    await lease.use(OTIS, done)
    lease.release(OTIS)
    expect(users).toEqual(["m", null, "o", null])
  })

  it("gives it back when the next turn never touches the screen", () => {
    const { users, lease } = setup()
    lease.keepForHelp(MABEL)
    lease.release(MABEL)
    expect(users).toEqual(["m"])
    lease.release({ ...MABEL, turnId: "t3" })
    expect(users).toEqual(["m", null])
  })

  it("frees the screen of a pea that is gone, even one waiting for help", async () => {
    const { users, lease } = setup()
    await lease.use(MABEL, done)
    lease.keepForHelp(MABEL)
    lease.release(MABEL)
    await expect(lease.use(OTIS, done)).rejects.toThrow("Mabel")
    lease.drop(OTIS.peaId)
    await expect(lease.use(OTIS, done)).rejects.toThrow("Mabel")
    lease.drop(MABEL.peaId)
    expect(await lease.use(OTIS, done)).toBe("done")
    expect(users).toEqual(["m", null, "o"])
  })
})
