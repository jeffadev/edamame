import { z } from "zod"

/**
 * The command-line tools a pea can run on. Each is installed and signed in on
 * the machine running edamame, so peas use a subscription, never an API key.
 * Adding one: see "Adding a CLI" in docs/SPEC.md.
 */
export const CLIS = [{ id: "claude", label: "Claude" }] as const
export const CLI_IDS = ["claude"] as const
export const cliIdSchema = z.enum(CLI_IDS)
export type CliId = z.infer<typeof cliIdSchema>

/** Models a pea can run on. An id is passed straight to its CLI. */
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
] as const

export const PEA_MODEL_IDS = [
  "claude-opus-5-6",
  "claude-sonnet-5-6",
  "claude-haiku-5-5",
  "claude-fable-5-2",
] as const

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
