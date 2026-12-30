import { z } from "zod"

import { AppError } from "../../lib/errors"
import { COMPUTER_CONTAINER } from "./container"
import { runRuntime, type RuntimeName } from "./runtime"

const TIMEOUT_MS = 150_000

const resultSchema = z.array(z.string().nullable())

export interface PageWithPicture {
  url: string
  /** The address of the picture itself, when it is known. */
  picture?: string | undefined
}

/** Runs inside the computer; see `computer/bin/page-pictures`. */
export async function getPagePictures(
  runtime: RuntimeName,
  pages: PageWithPicture[],
): Promise<(Uint8Array | null)[]> {
  const { ok, stdout, stderr } = await runRuntime(
    runtime,
    ["exec", "-i", "--user", "pea", COMPUTER_CONTAINER, "page-pictures"],
    { stdin: JSON.stringify(pages), timeoutMs: TIMEOUT_MS },
  )
  if (!ok) {
    const reason = stderr.split("\n").at(-1) ?? ""
    throw new AppError(422, "PAGE_PICTURES", reason)
  }
  return resultSchema
    .parse(JSON.parse(new TextDecoder().decode(stdout)))
    .map((data) => (data === null ? null : Uint8Array.fromBase64(data)))
}
