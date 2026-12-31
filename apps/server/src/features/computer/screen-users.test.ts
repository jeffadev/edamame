import { describe, expect, it } from "bun:test"

import { createScreenUsers } from "./screen-users"

const MABEL = { peaId: "m", name: "Mabel", turnId: "t1" }
const OTIS = { peaId: "o", name: "Otis", turnId: "t2" }

function setup(options?: { idleMs?: number; userBusyMs?: number }) {
  const changes: string[][] = []
  const users = createScreenUsers((peaIds) => changes.push(peaIds), options)
  return { changes, users }
}

function done() {
  return Promise.resolve("done")
}

/** An action that goes on until it is told to end. */
function longAction() {
  const { promise, resolve } = Promise.withResolvers<string>()
  return {
    run: () => promise,
    end: () => {
      resolve("done")
    },
  }
}

describe("screen users", () => {
  it("lets peas use the browser at the same time", async () => {
    const { changes, users } = setup()
    const long = longAction()
    const first = users.use(MABEL, "browser", long.run)
    expect(await users.use(OTIS, "browser", done)).toBe("done")
    expect(users.current()).toEqual(["m", "o"])
    long.end()
    await first
    users.release(MABEL)
    users.release(OTIS)
    expect(changes).toEqual([["m"], ["m", "o"], ["o"], []])
  })

  it("gives peas turns on the desktop, one action at a time", async () => {
    const { users } = setup()
    const order: string[] = []
    const long = longAction()
    const first = users.use(MABEL, "desktop", async () => {
      await long.run()
      order.push("m")
    })
    const second = users.use(OTIS, "desktop", () => {
      order.push("o")
      return done()
    })
    await Bun.sleep(5)
    expect(order).toEqual([])
    long.end()
    await Promise.all([first, second])
    expect(order).toEqual(["m", "o"])
  })

  it("goes on after an action on the desktop failed", async () => {
    const { users } = setup()
    const failing = () => Promise.reject(new Error("no"))
    await expect(users.use(MABEL, "desktop", failing)).rejects.toThrow("no")
    expect(await users.use(OTIS, "desktop", done)).toBe("done")
  })

  it("ends after an idle while, but not during a long action", async () => {
    const { changes, users } = setup({ idleMs: 20 })
    await users.use(MABEL, "browser", () => Bun.sleep(50))
    expect(changes).toEqual([["m"]])
    await Bun.sleep(40)
    expect(changes).toEqual([["m"], []])
  })

  it("keeps others off the desktop while a pea waits for help there", async () => {
    const { changes, users } = setup()
    await users.use(MABEL, "desktop", done)
    users.keepForHelp(MABEL, "desktop")
    users.release(MABEL)
    expect(users.current()).toEqual(["m"])
    await expect(users.use(OTIS, "desktop", done)).rejects.toThrow("taken")
    expect(await users.use(OTIS, "browser", done)).toBe("done")
    const next = { ...MABEL, turnId: "t3" }
    await users.use(next, "desktop", done)
    users.release(next)
    expect(await users.use(OTIS, "desktop", done)).toBe("done")
    expect(changes).toEqual([["m"], ["m", "o"], ["o"]])
  })

  it("lets go when the next turn never touches the screen", () => {
    const { users } = setup()
    users.keepForHelp(MABEL, "browser")
    users.release(MABEL)
    expect(users.current()).toEqual(["m"])
    users.release({ ...MABEL, turnId: "t3" })
    expect(users.current()).toEqual([])
  })

  it("keeps others off the desktop while the user is typing", async () => {
    const { users } = setup({ userBusyMs: 20 })
    users.userActs("m")
    await expect(users.use(OTIS, "desktop", done)).rejects.toThrow("taken")
    expect(await users.use(MABEL, "desktop", done)).toBe("done")
    await Bun.sleep(30)
    expect(await users.use(OTIS, "desktop", done)).toBe("done")
  })

  it("forgets a pea that is gone, even one waiting for help", async () => {
    const { users } = setup()
    users.keepForHelp(MABEL, "desktop")
    users.drop(MABEL.peaId)
    expect(await users.use(OTIS, "desktop", done)).toBe("done")
    expect(users.current()).toEqual(["o"])
  })
})
