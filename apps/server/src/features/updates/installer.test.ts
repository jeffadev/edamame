import { existsSync } from "node:fs"
import {
  chmod,
  mkdir,
  mkdtemp,
  rename,
  rm,
  utimes,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { beforeEach, describe, expect, it } from "bun:test"

import { createInstaller, launchdInstaller, updatePlist } from "./installer"

const SCRIPT = resolve(
  import.meta.dir,
  "../../../../../deploy/launchd/run-update.sh",
)

/**
 * Enough of launchctl: a job is a file named after its label. Loading one runs
 * the real run-update.sh. That launchd keeps it apart only a Mac can show.
 */
const LAUNCHCTL = `#!/bin/bash
cd "$(dirname "$0")"
echo "$*" >>calls
case "$1" in
  print) [ -e "job" ] ;;
  bootout) [ -e "job" ] && rm job ;;
  bootstrap)
    if [ -e refuse ] || [ -e job ]; then exit 5; fi
    touch job
    cp "$3" loaded.plist
    [ ! -e silent ] || exit 0
    data="$(dirname "$3")"
    PATH="$PWD:$PATH" bash root/deploy/launchd/run-update.sh \\
      "$2/edamame.update" "$3" "$data/update.log" "$data/update.exit-code" \\
      >/dev/null 2>&1 &
    ;;
esac
`

async function fakeMac(update: string) {
  const bin = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const dataDir = join(bin, "data")
  const root = join(bin, "root")
  await mkdir(dataDir)
  await mkdir(join(root, "deploy/launchd"), { recursive: true })
  await writeFile(
    join(root, "deploy/launchd/run-update.sh"),
    await Bun.file(SCRIPT).text(),
  )
  await writeFile(join(root, "deploy/edamame"), update)
  const launchctl = join(bin, "launchctl")
  await writeFile(launchctl, LAUNCHCTL)
  await chmod(launchctl, 0o755)
  const run = launchdInstaller({
    launchctl,
    uid: 501,
    dataDir,
    root,
    env: { PATH: "/service/bin:/bin", HOME: "/Users/a&b", SECRET: "no" },
    pollMs: 10,
  })
  const read = (name: string) => Bun.file(join(bin, name)).text()
  const has = (name: string) => existsSync(join(bin, name))
  const loads = async () =>
    (await read("calls"))
      .split("\n")
      .filter((line) => line.startsWith("bootstrap"))
  return { bin, dataDir, root, run, read, has, loads }
}

describe("who can update itself", () => {
  it("is neither a plain process nor a service without its tool", () => {
    const config = { dataDir: "/data", isSystemdService: false }
    const plain = { ...config, isLaunchdAgent: false }
    expect(createInstaller(plain, "/root")).toBeNull()
    if (Bun.which("launchctl") === null) {
      const agent = { ...config, isLaunchdAgent: true }
      expect(createInstaller(agent, "/root")).toBeNull()
    }
  })
})

describe("updating under launchd", () => {
  let mac: Awaited<ReturnType<typeof fakeMac>>
  beforeEach(async () => {
    mac = await fakeMac('echo "got $1"; exit 3')
  })

  it("describes a job that runs once, with only what it needs", () => {
    const plist = updatePlist(["/bin/bash", "/a & b/run.sh"], {
      PATH: "/service/bin:/bin",
      EDAMAME_PASSCODE: "secret",
    })
    expect(plist).toContain("<string>edamame.update</string>")
    expect(plist).toContain("<string>/a &amp; b/run.sh</string>")
    expect(plist).toContain(
      "<key>PATH</key>\n    <string>/service/bin:/bin</string>",
    )
    expect(plist).toContain("<key>RunAtLoad</key>\n  <true/>")
    expect(plist).not.toContain("KeepAlive")
    expect(plist).not.toContain("secret")
  })

  it("runs the update as a job of its own and hears how it ended", async () => {
    expect(await mac.run()).toBe(3)
    const plist = join(mac.dataDir, "update.plist")
    expect(await mac.loads()).toEqual([`bootstrap gui/501 ${plist}`])
    const loaded = await mac.read("loaded.plist")
    const script = join(mac.root, "deploy/launchd/run-update.sh")
    const log = join(mac.dataDir, "update.log")
    const command = [
      "/bin/bash",
      script,
      "gui/501/edamame.update",
      plist,
      log,
      join(mac.dataDir, "update.exit-code"),
    ]
    expect(loaded).toContain(
      command.map((part) => `    <string>${part}</string>`).join("\n"),
    )
    expect(loaded).toContain("/Users/a&amp;b")
    expect(await mac.read("data/update.log")).toContain("got update")
    expect((await Bun.file(log).stat()).mode & 0o777).toBe(0o600)
  })

  it("leaves no job and no plist behind, and can go again", async () => {
    await mac.run()
    await mac.run()
    for (let tries = 0; tries < 100 && mac.has("job"); tries += 1) {
      await Bun.sleep(10)
    }
    expect(mac.has("job")).toBe(false)
    expect(mac.has("data/update.plist")).toBe(false)
    expect(await mac.loads()).toHaveLength(2)
  })

  it("waits for one that is going already", async () => {
    await writeFile(join(mac.bin, "job"), "")
    const ended = mac.run()
    await Bun.sleep(50)
    // In one step, as the job does it: half a result reads as a failure.
    const result = join(mac.dataDir, "update.exit-code")
    await writeFile(`${result}.new`, "0\n")
    await rename(`${result}.new`, result)
    expect(await ended).toBe(0)
    expect(await mac.loads()).toHaveLength(0)
  })

  it("says it failed when the job dies without a word", async () => {
    await writeFile(join(mac.bin, "silent"), "")
    const ended = mac.run()
    while (!mac.has("loaded.plist")) {
      await Bun.sleep(5)
    }
    await rm(join(mac.bin, "job"))
    expect(await ended).toBe(1)
  })

  it("does not wait for one that hangs, and starts afresh", async () => {
    await writeFile(join(mac.bin, "job"), "")
    const plist = join(mac.dataDir, "update.plist")
    await writeFile(plist, "")
    const longAgo = new Date(Date.now() - 60 * 60_000)
    await utimes(plist, longAgo, longAgo)
    expect(await mac.run()).toBe(3)
    expect(await mac.loads()).toHaveLength(1)
  })

  it("throws when launchd refuses, and cleans up", async () => {
    await writeFile(join(mac.bin, "refuse"), "")
    await expect(mac.run()).rejects.toThrow("did not accept")
    expect(mac.has("data/update.plist")).toBe(false)
  })
})
