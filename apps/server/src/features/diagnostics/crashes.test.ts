import { join } from "node:path"

import { describe, expect, it } from "bun:test"

/** Stands in for the server: what it writes down, it prints. */
function program(crash: string) {
  return `
import { watchForCrashes } from ${JSON.stringify(join(import.meta.dir, "crashes.ts"))}
watchForCrashes({
  report: ({ kind, where, error }) => console.log(kind, where, error.message),
  flush: async () => { await Bun.sleep(20); console.log("written") },
})
setInterval(() => undefined, 1000)
${crash}
`
}

async function run(crash: string) {
  const child = Bun.spawn([process.execPath, "-e", program(crash)], {
    stdout: "pipe",
    stderr: "pipe",
  })
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ])
  return { out: out.trim().split("\n"), err, code: await child.exited }
}

describe("a crash of the server", () => {
  it("is written down before the process ends as it always did", async () => {
    const thrown = await run(`setTimeout(() => { throw new Error("odd") }, 1)`)
    expect(thrown.code).toBe(1)
    expect(thrown.err).toContain("odd")
    expect(thrown.out).toEqual([
      "server_crashed process.exception odd",
      "written",
    ])

    const rejected = await run(`void Promise.reject(new Error("lost"))`)
    expect(rejected.code).toBe(1)
    expect(rejected.out).toEqual([
      "server_crashed process.rejection lost",
      "written",
    ])
  }, 20_000)
})
