import { join } from "node:path"

import type { Config } from "../../env"

/** In the data folder: what the last update printed. */
export const UPDATE_LOG = "update.log"

/**
 * Runs `edamame update`. Resolves with its exit code, if this server lives to
 * see it: an update that goes in restarts the server halfway.
 */
export type RunUpdate = () => Promise<number>

/**
 * How this server can update itself, or null when it cannot. The update
 * restarts the service, and systemd stops everything the service started, so
 * it runs as a unit of its own. On a Mac there is nothing like that which was
 * tried, and an update that dies halfway there would leave edamame stopped:
 * the user runs the command themselves.
 */
export function createInstaller(
  config: Pick<Config, "isSystemdService" | "dataDir">,
  root: string,
): RunUpdate | null {
  const systemdRun = Bun.which("systemd-run")
  if (!config.isSystemdService || systemdRun === null) {
    return null
  }
  const log = `append:${join(config.dataDir, UPDATE_LOG)}`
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
