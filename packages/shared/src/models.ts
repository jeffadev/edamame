import { z } from "zod"

/**
 * The command-line tools a pea can run on. Each is installed and signed in on
 * the machine running edamame, so peas use a subscription, never an API key.
 * Adding one: see "Adding a CLI" in docs/SPEC.md.
 */
export const CLIS = [
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
] as const
export const CLI_IDS = ["claude", "codex"] as const
export const cliIdSchema = z.enum(CLI_IDS)
export type CliId = z.infer<typeof cliIdSchema>

/**
 * Models a pea can run on. An id is passed straight to its CLI. The first of a
 * CLI is what new peas get when only that CLI is signed in.
 */
export const PEA_MODELS = [
  {
    id: "claude-opus-5-6",
    cli: "claude",
    label: "Opus 5.6",
    blurb: "Smart all-rounder",
  },
  {
    id: "claude-sonnet-5-6",
    cli: "claude",
    label: "Sonnet 5.6",
    blurb: "Quick and capable",
  },
  {
    id: "claude-haiku-5-5",
    cli: "claude",
    label: "Haiku 5.5",
    blurb: "Tiny and speedy",
  },
  {
    id: "claude-fable-5-2",
    cli: "claude",
    label: "Fable 5.2",
    blurb: "Biggest brain",
  },
  {
    id: "gpt-6.2-sol",
    cli: "codex",
    label: "Sol 6.2",
    blurb: "Everyday go-to",
  },
  {
    id: "gpt-6.3-astra",
    cli: "codex",
    label: "Astra 6.3",
    blurb: "Deepest thinker",
  },
  {
    id: "gpt-6.1-terra",
    cli: "codex",
    label: "Terra 6.1",
    blurb: "Sharp eyes, light touch",
  },
  {
    id: "gpt-6-luna",
    cli: "codex",
    label: "Luna 6",
    blurb: "Small and nimble",
  },
] as const

export const PEA_MODEL_IDS = [
  "claude-opus-5-6",
  "claude-sonnet-5-6",
  "claude-haiku-5-5",
  "claude-fable-5-2",
  "gpt-6.2-sol",
  "gpt-6.3-astra",
  "gpt-6.1-terra",
  "gpt-6-luna",
] as const

/** For new peas, unless the user chose another or only another CLI works. */
export const DEFAULT_PEA_MODEL = "claude-opus-5-6"

export const peaModelSchema = z.enum(PEA_MODEL_IDS)
export type PeaModel = z.infer<typeof peaModelSchema>

export const modelInfoSchema = z.object({
  id: peaModelSchema,
  /** The CLI that runs it. */
  cli: cliIdSchema,
  label: z.string(),
  blurb: z.string(),
})
export type ModelInfo = z.infer<typeof modelInfoSchema>

/** Which CLI runs a model: a pea's model decides what it runs on. */
export function cliOfModel(model: PeaModel): CliId {
  return PEA_MODELS.find(({ id }) => id === model)?.cli ?? "claude"
}
