import { constants } from "node:os"

const EXIT_PATTERN = /process exited with code (\d+)/
const SIGNAL_PATTERN = /process terminated by signal (SIG[A-Z0-9]+)/
/** What a shell adds to the number of a signal. */
const SIGNAL_BASE = 128

/** How the CLI's process ended. The SDK only says so in its error message. */
export function readExitCode(message: string) {
  const code = EXIT_PATTERN.exec(message)?.[1]
  if (code !== undefined) {
    return Number(code)
  }
  const name = SIGNAL_PATTERN.exec(message)?.[1]
  const signal = Object.entries(constants.signals).find(
    ([known]) => known === name,
  )?.[1]
  return signal === undefined ? null : SIGNAL_BASE + signal
}
