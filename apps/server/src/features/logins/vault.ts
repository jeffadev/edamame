import { randomBytes } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

const KEY_FILE = "vault.key"
const KEY_BYTES = 32
const IV_BYTES = 12
const ALGORITHM = "AES-GCM"

/** The key in the data folder, made on first use and never replaced. */
async function loadKey(dataDir: string) {
  const path = join(dataDir, KEY_FILE)
  // "wx" fails on an existing file, whatever state that is in.
  await writeFile(path, randomBytes(KEY_BYTES), {
    mode: 0o600,
    flag: "wx",
  }).catch((error: unknown) => {
    if (!(error instanceof Error && "code" in error)) {
      throw error
    }
    if (error.code !== "EEXIST") {
      throw error
    }
  })
  const bytes = new Uint8Array(await readFile(path))
  if (bytes.byteLength !== KEY_BYTES) {
    throw new Error(`${KEY_FILE} is damaged`)
  }
  return await crypto.subtle.importKey("raw", bytes, ALGORITHM, false, [
    "encrypt",
    "decrypt",
  ])
}

/** Seals text with AES-256-GCM. `context` must be the same to open it. */
export function createVault(dataDir: string) {
  let loading: Promise<CryptoKey> | null = null

  function key() {
    loading ??= loadKey(dataDir).catch((error: unknown) => {
      loading = null
      throw error
    })
    return loading
  }

  function parameters(iv: Uint8Array<ArrayBuffer>, context: string) {
    const additionalData = new TextEncoder().encode(context)
    return { name: ALGORITHM, iv, additionalData }
  }

  return {
    /** Base64 of a fresh IV followed by the ciphertext. */
    async seal(text: string, context: string) {
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
      const ciphertext = await crypto.subtle.encrypt(
        parameters(iv, context),
        await key(),
        new TextEncoder().encode(text),
      )
      return Buffer.concat([iv, new Uint8Array(ciphertext)]).toString("base64")
    },

    async open(sealed: string, context: string) {
      const bytes = Uint8Array.from(Buffer.from(sealed, "base64"))
      const text = await crypto.subtle.decrypt(
        parameters(bytes.slice(0, IV_BYTES), context),
        await key(),
        bytes.slice(IV_BYTES),
      )
      return new TextDecoder().decode(text)
    },
  }
}

export type Vault = ReturnType<typeof createVault>
