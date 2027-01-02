import { chmod, readFile, rm, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"

import type { Config } from "../../env"

/** In the data folder: what the last update printed. */
export const UPDATE_LOG = "update.log"

/**
 * One label for every update, so launchd itself refuses a second one while the
 * first still runs, also when the server was restarted in between.
 */
const MAC_JOB = "edamame.update"
/** In the data folder too. In ~/Library/LaunchAgents, each login would update. */
const MAC_PLIST = "update.plist"
const MAC_RESULT = "update.exit-code"
/** What the job needs to work like the service. No settings, no secrets. */
const MAC_ENV = ["PATH", "HOME", "USER", "TMPDIR"]
/** An update that takes longer hangs, or was killed before it could say so. */
const MAC_LIMIT_MS = 30 * 60_000
const MAC_TRIES = 20

/**
 * Runs `edamame update`. Resolves with its exit code, if this server lives to
 * see it: an update that goes in restarts the server halfway.
 */
export type RunUpdate = () => Promise<number>

/**
 * How this server can update itself, or null when it cannot. The update
 * restarts the service, and both systemd and launchd stop everything the
 * service started, so it runs as a job of its own: a transient unit on Linux,
 * a one-shot LaunchAgent on a Mac.
 */
export function createInstaller(
  config: Pick<Config, "isSystemdService" | "isLaunchdAgent" | "dataDir">,
  root: string,
): RunUpdate | null {
  const systemdRun = Bun.which("systemd-run")
  if (config.isSystemdService && systemdRun !== null) {
    return systemdInstaller(systemdRun, config.dataDir, root)
  }
  const launchctl = Bun.which("launchctl")
  const uid = process.getuid?.()
  if (config.isLaunchdAgent && launchctl !== null && uid !== undefined) {
    return launchdInstaller({
      launchctl,
      uid,
      dataDir: config.dataDir,
      root,
      env: Bun.env,
    })
  }
  return null
}

function systemdInstaller(
  systemdRun: string,
  dataDir: string,
  root: string,
): RunUpdate {
  const log = `append:${join(dataDir, UPDATE_LOG)}`
  return async function runUpdate() {
    const unit = `edamame-update-${String(Date.now())}`
    const command = [
      systemdRun,
      "--user",
      "--collect",
      "--wait",
      "--quiet",
      `--unit=${unit}`,
      "--description=Update edamame",
      // The service's own, so the update finds what the service finds.
      `--setenv=PATH=${Bun.env.PATH ?? ""}`,
      "--property=UMask=0077",
      `--property=StandardOutput=${log}`,
      `--property=StandardError=${log}`,
      "bash",
      join(root, "deploy/edamame"),
      "update",
    ]
    const child = Bun.spawn(command, {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    })
    return await child.exited
  }
}

export interface LaunchdOptions {
  launchctl: string
  uid: number
  dataDir: string
  root: string
  env: Record<string, string | undefined>
  /** Between two looks at the job. */
  pollMs?: number
}

function xml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
}

/** Started when it is loaded, once: without KeepAlive nothing starts it again. */
export function updatePlist(
  command: string[],
  env: Record<string, string | undefined>,
) {
  const variables = MAC_ENV.flatMap((name) => {
    const value = env[name]
    return value === undefined
      ? []
      : [`    <key>${name}</key>`, `    <string>${xml(value)}</string>`]
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${MAC_JOB}</string>
  <key>ProgramArguments</key>
  <array>
${command.map((part) => `    <string>${xml(part)}</string>`).join("\n")}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${variables.join("\n")}
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>ProcessType</key>
  <string>Interactive</string>
</dict>
</plist>
`
}

/**
 * The job (deploy/launchd/run-update.sh) leaves its exit code in a file and
 * then removes itself. launchctl only tells whether there is a job: what it
 * prints about one is not meant to be read by programs.
 */
export function launchdInstaller(options: LaunchdOptions): RunUpdate {
  const { dataDir, root, env, pollMs = 1000 } = options
  const domain = `gui/${String(options.uid)}`
  const target = `${domain}/${MAC_JOB}`
  const plist = join(dataDir, MAC_PLIST)
  const result = join(dataDir, MAC_RESULT)

  async function launchctl(...args: string[]) {
    const child = Bun.spawn([options.launchctl, ...args], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    })
    return (await child.exited) === 0
  }
  const isLoaded = () => launchctl("print", target)

  async function exitCode() {
    const text = await readFile(result, "utf8").catch(() => null)
    if (text === null) {
      return null
    }
    const code = Number.parseInt(text, 10)
    return Number.isNaN(code) ? 1 : code
  }

  async function isOverdue() {
    const made = await stat(plist).catch(() => null)
    return made !== null && Date.now() - made.mtimeMs > MAC_LIMIT_MS
  }

  /** launchctl can return before the job is gone. */
  async function unload() {
    await launchctl("bootout", target)
    for (let tries = 0; await isLoaded(); tries += 1) {
      if (tries === MAC_TRIES) {
        throw new Error("launchd does not let go of the last update")
      }
      await Bun.sleep(pollMs)
    }
  }

  async function start() {
    await rm(result, { force: true })
    const script = join(root, "deploy/launchd/run-update.sh")
    const log = join(dataDir, UPDATE_LOG)
    const command = ["/bin/bash", script, target, plist, log, result]
    await writeFile(plist, updatePlist(command, env))
    // launchd refuses one that others may write to.
    await chmod(plist, 0o600)
    // Right after a bootout, launchd may need another moment.
    for (let tries = 1; !(await launchctl("bootstrap", domain, plist));) {
      if (await isLoaded()) {
        return
      }
      if (tries === MAC_TRIES) {
        await rm(plist, { force: true })
        throw new Error("launchd did not accept the update")
      }
      tries += 1
      await Bun.sleep(pollMs)
    }
  }

  return async function runUpdate() {
    // One that a server before this one started is waited for, not repeated.
    const isGoing =
      (await isLoaded()) && (await exitCode()) === null && !(await isOverdue())
    if (!isGoing) {
      await unload()
      await start()
    }
    for (;;) {
      const isThere = await isLoaded()
      // Read after looking: the job writes it before it goes.
      const code = await exitCode()
      if (code !== null) {
        return code
      }
      if (!isThere) {
        return 1
      }
      if (await isOverdue()) {
        await unload()
        return 1
      }
      await Bun.sleep(pollMs)
    }
  }
}
