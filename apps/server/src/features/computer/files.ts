import { AppError } from "../../lib/errors"
import { COMPUTER_CONTAINER } from "./container"
import { ComputerUnavailableError } from "./lifecycle"
import { runRuntime, type RuntimeName } from "./runtime"

const TRANSFER_TIMEOUT_MS = 120_000
const UPLOADS_DIR = "/shared/uploads"
const UNSAFE_PATH_PATTERN = /[^\p{L}\p{N}._-]+/gu
const WRITE_SCRIPT = 'mkdir -p -- "$(dirname -- "$1")" && cat > "$1"'
const READ_SCRIPT =
  '[ -f "$1" ] || { echo "no such file: $1" >&2; exit 1; }; [ "$(stat -c %s -- "$1")" -le "$2" ] || { echo "that file is too big" >&2; exit 1; }; cat -- "$1"'

/** Where an upload shows up on the computer. */
export function computerUploadPath(file: { id: string; name: string }) {
  const name = file.name.replace(UNSAFE_PATH_PATTERN, "_")
  return `${UPLOADS_DIR}/${file.id.slice(-8)}-${name}`
}

/** Files going to and from the computer. It has to be up. */
export function createComputerFiles(runtime: RuntimeName | null) {
  /** Uploads waiting for the computer to be up, by path on the computer. */
  const waiting = new Map<string, string>()

  async function transfer(args: string[], script: string, stdin?: Uint8Array) {
    if (!runtime) {
      throw new ComputerUnavailableError("There is no container runtime")
    }
    const result = await runRuntime(
      runtime,
      [
        "exec",
        "-i",
        ...["--user", "pea"],
        ...[COMPUTER_CONTAINER, "sh", "-c", script, "sh"],
        ...args,
      ],
      { timeoutMs: TRANSFER_TIMEOUT_MS, ...(stdin ? { stdin } : {}) },
    )
    if (!result.ok) {
      throw new AppError(
        422,
        "COMPUTER_FILE",
        result.stderr || "Transfer failed",
      )
    }
    return result.stdout
  }

  return {
    async write(path: string, data: Uint8Array) {
      await transfer([path], WRITE_SCRIPT, data)
    },

    read(path: string, maxBytes: number) {
      return transfer([path, String(maxBytes)], READ_SCRIPT)
    },

    queue(computerPath: string, hostPath: string) {
      waiting.set(computerPath, hostPath)
    },

    async sendWaiting() {
      for (const [computerPath, hostPath] of waiting) {
        const data = await Bun.file(hostPath).bytes()
        await transfer([computerPath], WRITE_SCRIPT, data)
        waiting.delete(computerPath)
      }
    },
  }
}
