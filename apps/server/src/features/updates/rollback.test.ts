import { existsSync } from "node:fs"
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readlink,
  realpath,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { describe, expect, it } from "bun:test"

const DEPLOY = resolve(import.meta.dir, "../../../../../deploy")

/**
 * The real activate.sh, in a home folder of its own, on a Mac where every
 * command that could reach this machine is a fake. A server answers when its
 * agent is loaded and `current` is not a release called broken.
 */
const FAKES = {
  uname: "echo Darwin",
  sleep: "exit 0",
  tailscale: "exit 1",
  systemctl: "exit 1",
  launchctl: `
echo "$*" >>"$HOME/calls"
name="$(basename "\${!#}" .plist)"
case "$1" in
  print) [ -e "$HOME/job-$name" ] ;;
  bootout) rm "$HOME/job-$name" ;;
  bootstrap)
    case "$(readlink "$HOME/.local/share/edamame/current")" in
      *refused) exit 5 ;;
    esac
    touch "$HOME/job-$name" ;;
esac`,
  curl: `
[ -e "$HOME/job-edamame" ] || exit 7
case "$(readlink "$HOME/.local/share/edamame/current")" in *broken) exit 7 ;; esac
case "\${!#}" in */) echo '<script src="/assets/index.js">' ;; esac`,
}

async function activate(name: string) {
  const home = await realpath(await mkdtemp(join(tmpdir(), "edamame-test-")))
  const bin = join(home, ".local/bin")
  const app = join(home, ".local/share/edamame")
  const before = join(app, "releases/before")
  const release = join(app, "releases", name)
  await mkdir(bin, { recursive: true })
  for (const [command, script] of Object.entries(FAKES)) {
    await writeFile(join(bin, command), `#!/bin/bash\n${script}\n`)
    await chmod(join(bin, command), 0o755)
  }
  for (const folder of [before, release]) {
    await cp(DEPLOY, join(folder, "deploy"), { recursive: true })
  }
  await mkdir(join(app, "logs"))
  await writeFile(join(app, "logs/edamame.log"), "what went wrong\n")
  await writeFile(
    join(app, "edamame.env"),
    "EDAMAME_CONTAINER_RUNTIME=docker\n",
  )
  await symlink(before, join(app, "current"))
  await writeFile(join(home, "job-edamame"), "")

  const child = Bun.spawn(["bash", join(release, "deploy/activate.sh")], {
    // Nothing of this session, so not its service manager either.
    env: { HOME: home, PATH: `${bin}:/usr/bin:/bin`, SKIP_TAILSCALE: "1" },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  })
  const printed =
    (await new Response(child.stdout).text()) +
    (await new Response(child.stderr).text())
  return {
    exitCode: await child.exited,
    printed,
    current: await readlink(join(app, "current")),
    isRunning: existsSync(join(home, "job-edamame")),
    isKept: existsSync(release),
    before,
    release,
  }
}

describe("switching to a release", () => {
  it("stays on one that comes up", async () => {
    const done = await activate("good")
    expect(done.exitCode).toBe(0)
    expect(done.current).toBe(done.release)
    expect(done.isRunning).toBe(true)
  })

  it("goes back when the new one does not come up", async () => {
    const done = await activate("broken")
    expect(done.exitCode).toBe(1)
    expect(done.current).toBe(done.before)
    expect(done.isRunning).toBe(true)
    expect(done.isKept).toBe(false)
    expect(done.printed).toContain("what went wrong")
    expect(done.printed).toContain("The release from before runs again")
  })

  it("goes back when launchd refuses the new one", async () => {
    const done = await activate("refused")
    expect(done.exitCode).toBe(1)
    expect(done.current).toBe(done.before)
    expect(done.isRunning).toBe(true)
  })
})
