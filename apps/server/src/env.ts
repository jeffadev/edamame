import { homedir } from "node:os"
import { join, resolve } from "node:path"

import { peaModelSchema } from "@edamame/shared/models"
import { DEFAULT_SERVER_PORT } from "@edamame/shared/routes"
import { z } from "zod"

export const REPO_ROOT = resolve(import.meta.dir, "../../..")

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(DEFAULT_SERVER_PORT),
  HOST: z.string().default("127.0.0.1"),
  EDAMAME_DATA_DIR: z.string().default(join(REPO_ROOT, "data")),
  EDAMAME_WEB_DIST: z.string().default(join(REPO_ROOT, "apps/web/dist")),
  EDAMAME_PASSCODE: z.string().optional(),
  EDAMAME_AUTH: z.enum(["on", "off"]).default("on"),
  EDAMAME_CLAUDE_BIN: z.string().optional(),
  EDAMAME_CODEX_BIN: z.string().optional(),
  EDAMAME_DEFAULT_MODEL: peaModelSchema.optional(),
  EDAMAME_MAX_PEAS: z.coerce.number().int().min(1).default(12),
  EDAMAME_MAX_CONCURRENT_TURNS: z.coerce.number().int().min(1).default(2),
  EDAMAME_PEA_ANSWER_SECONDS: z.coerce.number().positive().default(600),
  EDAMAME_ROTATE_AT_TOKENS: z.coerce.number().int().min(1).default(100_000),
  EDAMAME_CONTAINER_RUNTIME: z.enum(["podman", "docker"]).optional(),
  EDAMAME_COMPUTER_MEMORY: z
    .string()
    .regex(/^\d+[kmg]$/i)
    .default("2g"),
  /** Set by systemd for the processes of a unit. */
  INVOCATION_ID: z.string().optional(),
})

export interface Config {
  port: number
  host: string
  dataDir: string
  webDist: string
  passcode: string | undefined
  authEnabled: boolean
  claudeBin: string
  codexBin: string
  /** Undefined: whatever suits the CLIs that are signed in. */
  defaultModel: z.infer<typeof peaModelSchema> | undefined
  maxPeas: number
  maxConcurrentTurns: number
  /** How long a pea waits for another one's answer. */
  peaAnswerMs: number
  rotateAtTokens: number
  containerRuntime: "podman" | "docker" | undefined
  computerMemory: string
  /** Running as a systemd unit: what we spawn dies with our restarts. */
  isSystemdService: boolean
}

/** Where a CLI is: as configured, on the PATH, or where installers put it. */
function findCli(name: string, configured: string | undefined) {
  return configured
    ? (Bun.which(configured) ?? configured)
    : (Bun.which(name) ?? join(homedir(), ".local/bin", name))
}

/** Fails fast, listing every invalid variable. Empty values count as unset. */
export function loadConfig(source: Record<string, string | undefined>): Config {
  const set = Object.entries(source).filter(([, value]) => value !== "")
  const env = envSchema.parse(Object.fromEntries(set))
  return {
    port: env.PORT,
    host: env.HOST,
    dataDir: resolve(env.EDAMAME_DATA_DIR),
    webDist: resolve(env.EDAMAME_WEB_DIST),
    passcode: env.EDAMAME_PASSCODE,
    authEnabled: env.EDAMAME_AUTH === "on",
    claudeBin: findCli("claude", env.EDAMAME_CLAUDE_BIN),
    codexBin: findCli("codex", env.EDAMAME_CODEX_BIN),
    defaultModel: env.EDAMAME_DEFAULT_MODEL,
    maxPeas: env.EDAMAME_MAX_PEAS,
    maxConcurrentTurns: env.EDAMAME_MAX_CONCURRENT_TURNS,
    peaAnswerMs: env.EDAMAME_PEA_ANSWER_SECONDS * 1000,
    rotateAtTokens: env.EDAMAME_ROTATE_AT_TOKENS,
    containerRuntime: env.EDAMAME_CONTAINER_RUNTIME,
    computerMemory: env.EDAMAME_COMPUTER_MEMORY.toLowerCase(),
    isSystemdService: env.INVOCATION_ID !== undefined,
  }
}
