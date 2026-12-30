export interface StackFrame {
  function: string | null
  file: string
  line: number | null
}

/** "at run (/a/b.ts:3:9)" or "at /a/b.ts:3:9", as Bun and Chrome write it. */
const AT_PATTERN = /^\s*at (?:(.+) \()?([^()]+?)(?::(\d+))?(?::\d+)?\)?$/
/** "run@https://a/b.js:3:9", as Safari and Firefox write it. */
const AT_SIGN_PATTERN = /^\s*([^@\s]*)@(\S+?)(?::(\d+))?(?::\d+)?$/
const FUNCTION_PATTERN = /^(?:async |new )?[\w$.<>#]{1,80}$/
const BUILT_IN_PATTERN = /^(?:native|(?:node|bun):[\w/.-]+)$/
const PACKAGE_FILE_PATTERN = /^[\w@.+/-]{1,200}$/
const OWN_FILE_PATTERN = /^(?:apps|packages)\/[\w@.$+/-]{1,200}\.[cm]?[jt]sx?$/
const WEB_FILE_PATTERN = /^\/(?:assets|src)\/[\w@.$+/-]{1,200}\.[cm]?[jt]sx?$/
const PACKAGES_DIR = "/node_modules/"

function parseLine(text: string): StackFrame | null {
  const found = AT_PATTERN.exec(text) ?? AT_SIGN_PATTERN.exec(text)
  const file = found?.[2]
  return file === undefined
    ? null
    : {
        function: found?.[1] ?? null,
        file,
        line: found?.[3] === undefined ? null : Number(found[3]),
      }
}

export function parseFrames(stack: string) {
  return stack.split("\n").flatMap((line) => parseLine(line) ?? [])
}

/** Only the lines that name a place in the code, without the message above. */
export function frameLines(stack: string, max: number) {
  return stack
    .split("\n")
    .filter((line) => parseLine(line) !== null)
    .slice(0, max)
    .map((line) => line.trim())
    .join("\n")
}

/** The file without where on the disk it is, or null when it is not ours. */
function publicFile(file: string, root: string) {
  if (BUILT_IN_PATTERN.test(file)) {
    return file
  }
  if (URL.canParse(file)) {
    const { protocol, pathname } = new URL(file)
    if (protocol !== "file:") {
      return protocol.startsWith("http") && WEB_FILE_PATTERN.test(pathname)
        ? `web${pathname}`
        : null
    }
  }
  const path = file.replace(/^file:\/\//, "")
  const packageAt = path.lastIndexOf(PACKAGES_DIR)
  if (packageAt !== -1) {
    const inPackage = path.slice(packageAt + 1)
    return PACKAGE_FILE_PATTERN.test(inPackage) ? inPackage : null
  }
  const inRepo = path.startsWith(`${root}/`) ? path.slice(root.length + 1) : ""
  return OWN_FILE_PATTERN.test(inRepo) && !inRepo.includes("..") ? inRepo : null
}

/**
 * Frames fit to leave this machine: function, path inside the repo or a
 * package, line. A frame from anywhere else is dropped whole.
 */
export function publicFrames(stack: string, root: string): StackFrame[] {
  return parseFrames(stack).flatMap((frame) => {
    const file = publicFile(frame.file, root)
    const name = frame.function
    return file === null
      ? []
      : [
          {
            function:
              name !== null && FUNCTION_PATTERN.test(name) ? name : null,
            file,
            line: frame.line,
          },
        ]
  })
}
