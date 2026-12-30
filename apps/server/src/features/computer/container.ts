import { join } from "node:path"

import { z } from "zod"

import { REPO_ROOT } from "../../env"
import { type RunOptions, runRuntime, type RuntimeName } from "./runtime"

export const COMPUTER_CONTAINER = "edamame-computer"
export const COMPUTER_IMAGE = "localhost/edamame-computer:latest"
const IMAGE_DIR = join(REPO_ROOT, "computer")
const REACH_TIMEOUT_MS = 15_000
const BUILD_TIMEOUT_MS = 90 * 60_000
/** Says which sources an image was built from. */
const SOURCE_LABEL = "edamame.source"
/** Loaded from outside at every start, so not part of the image. */
const NOT_IN_IMAGE = new Set(["firewall.nft"])
const PIDS_LIMIT = "2048"
/** Chromium keeps its page buffers here. */
const SHM_SIZE = "512m"
const CPU_LIMIT = "2"
const SCREEN_WAIT_MS = 45_000
/** Ends as soon as the display answers. */
const SCREEN_WAIT_SCRIPT =
  "source desktop-env; for _ in {1..100}; do xset q >/dev/null 2>&1 && exit 0; sleep 0.3; done; exit 1"
const STOP_SECONDS = "3"
/** The lines of /proc/net/dev that are not a real interface. */
const NO_NETWORK_PATTERN = "^(Inter-| face|[[:space:]]*lo:)"
const PERCENT_PATTERN = /[\d.]+/
const SIZE_PATTERN = /([\d.]+)\s*([kKMGT]?i?)B/g
const SIZE_UNITS: Record<string, number> = {
  "": 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  Ki: 2 ** 10,
  Mi: 2 ** 20,
  Gi: 2 ** 30,
  Ti: 2 ** 40,
}

const inspectSchema = z.array(
  z.object({
    State: z.object({ Running: z.boolean(), StartedAt: z.string() }),
  }),
)

export interface ComputerStats {
  cpuPercent: number | null
  memoryBytes: number | null
  memoryLimitBytes: number | null
}

/** "100.8MB / 1.074GB" to bytes. */
export function parseSizes(text: string) {
  return [...text.matchAll(SIZE_PATTERN)].map(([, amount, unit]) =>
    Math.round(Number(amount) * (SIZE_UNITS[unit ?? ""] ?? 1)),
  )
}

/** One hash over everything the image is built from. */
async function sourceHash() {
  const files = await Array.fromAsync(
    new Bun.Glob("**/*").scan({ cwd: IMAGE_DIR, dot: true }),
  )
  const hasher = new Bun.CryptoHasher("sha256")
  for (const file of files.sort()) {
    if (!NOT_IN_IMAGE.has(file)) {
      hasher.update(`${file}\n`)
      hasher.update(await Bun.file(join(IMAGE_DIR, file)).bytes())
    }
  }
  return hasher.digest("hex").slice(0, 16)
}

function lastLine(text: string) {
  return text.trim().split("\n").at(-1) ?? ""
}

/** The individual container commands; `lifecycle.ts` decides when. */
export function createContainer(
  runtime: RuntimeName,
  options: { memory: string; serverPort: number; ownScope: boolean },
) {
  async function must(what: string, args: string[], run?: RunOptions) {
    const result = await runRuntime(runtime, args, run)
    if (!result.ok) {
      const reason = lastLine(result.stderr) || `${runtime} failed`
      throw new Error(`Could not ${what}: ${reason}`)
    }
    return result
  }

  return {
    /** Whether podman answers at all. On a Mac it needs its VM for that. */
    async isReachable() {
      const { ok } = await runRuntime(runtime, ["info"], {
        timeoutMs: REACH_TIMEOUT_MS,
      })
      return ok
    },

    async inspect() {
      const { ok, stdout } = await runRuntime(runtime, [
        "container",
        "inspect",
        COMPUTER_CONTAINER,
      ])
      if (!ok) {
        return null
      }
      const [found] = inspectSchema.parse(
        JSON.parse(new TextDecoder().decode(stdout)),
      )
      return found
        ? {
            running: found.State.Running,
            startedAt: Date.parse(found.State.StartedAt),
          }
        : null
    },

    /** False when there is no image, or it was built from older sources. */
    async hasCurrentImage() {
      const { ok, stdout } = await runRuntime(runtime, [
        "image",
        "inspect",
        ...["--format", `{{index .Config.Labels "${SOURCE_LABEL}"}}`],
        COMPUTER_IMAGE,
      ])
      const built = new TextDecoder().decode(stdout).trim()
      return ok && built === (await sourceHash())
    },

    async build(onProgress: (step: string) => void) {
      const label = `${SOURCE_LABEL}=${await sourceHash()}`
      await must(
        "build the computer image",
        ["build", "--label", label, "-t", COMPUTER_IMAGE, IMAGE_DIR],
        {
          timeoutMs: BUILD_TIMEOUT_MS,
          onLine: (line) => {
            if (line.startsWith("STEP")) {
              onProgress(line)
            }
          },
        },
      )
    },

    /** Its files live on volumes, so a new one picks up where it left off. */
    async remove() {
      await must("remove the old computer", [
        "rm",
        "--force",
        COMPUTER_CONTAINER,
      ])
    },

    async create() {
      await must("create the computer", [
        "create",
        ...["--name", COMPUTER_CONTAINER],
        ...["--hostname", "computer"],
        "--init",
        ...["--memory", options.memory],
        ...["--memory-swap", options.memory],
        ...["--shm-size", SHM_SIZE],
        ...["--cpus", CPU_LIMIT],
        ...["--pids-limit", PIDS_LIMIT],
        // User-mode networking: the computer has its own network namespace.
        ...(runtime === "podman" ? ["--network", "pasta"] : []),
        ...["--volume", "edamame-peas:/peas"],
        ...["--volume", "edamame-shared:/shared"],
        // The desktop's own home: settings, and the browser's sign-ins.
        ...["--volume", "edamame-desktop:/home/pea"],
        COMPUTER_IMAGE,
      ])
    },

    async start() {
      await must("start the computer", ["start", COMPUTER_CONTAINER], {
        ownScope: options.ownScope,
      })
    },

    /** False when it runs but its network helper is gone: loopback only. */
    async hasNetwork() {
      const { ok } = await runRuntime(runtime, [
        "exec",
        COMPUTER_CONTAINER,
        "grep",
        "-qvE",
        NO_NETWORK_PATTERN,
        "/proc/net/dev",
      ])
      return ok
    },

    async stop() {
      await runRuntime(runtime, [
        "stop",
        "-t",
        STOP_SECONDS,
        COMPUTER_CONTAINER,
      ])
    },

    /** Whether the desktop came up, giving it a while to do so. */
    async waitForScreen() {
      const { ok } = await runRuntime(
        runtime,
        ["exec", COMPUTER_CONTAINER, "bash", "-c", SCREEN_WAIT_SCRIPT],
        { timeoutMs: SCREEN_WAIT_MS },
      )
      return ok
    },

    /** Must run after every start: rules die with the network namespace. */
    async applyFirewall() {
      const template = await Bun.file(join(IMAGE_DIR, "firewall.nft")).text()
      await must(
        "set up the computer's firewall",
        [
          "run",
          "--rm",
          "-i",
          // SELinux, as in the VM on a Mac, may keep a container from nftables.
          ...["--security-opt", "label=disable"],
          ...["--network", `container:${COMPUTER_CONTAINER}`],
          ...["--cap-drop", "ALL"],
          ...["--cap-add", "NET_ADMIN"],
          ...["--user", "root"],
          COMPUTER_IMAGE,
          "nft",
          "-f",
          "-",
        ],
        {
          stdin: template.replaceAll(
            "@SERVER_PORT@",
            String(options.serverPort),
          ),
        },
      )
    },

    async stats(): Promise<ComputerStats | null> {
      const { ok, stdout } = await runRuntime(runtime, [
        "stats",
        "--no-stream",
        "--format",
        "{{.CPUPerc}}|{{.MemUsage}}",
        COMPUTER_CONTAINER,
      ])
      if (!ok) {
        return null
      }
      const [cpu = "", memory = ""] = new TextDecoder()
        .decode(stdout)
        .split("|")
      const [memoryBytes, memoryLimitBytes] = parseSizes(memory)
      const percent = PERCENT_PATTERN.exec(cpu)?.[0]
      return {
        cpuPercent: percent === undefined ? null : Number(percent),
        memoryBytes: memoryBytes ?? null,
        memoryLimitBytes: memoryLimitBytes ?? null,
      }
    },
  }
}

export type Container = ReturnType<typeof createContainer>
