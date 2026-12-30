/** Models that run on the same CLI. */
export interface BrainGroup<Model> {
  cli: string
  /** The CLI's name, or null when there is only one and no need to say it. */
  label: string | null
  models: Model[]
}

/**
 * Splits models by the CLI that runs them, in the order they come. Loose about
 * ids on purpose, so tests can make up a CLI that edamame doesn't have.
 */
export function groupBrains<Model extends { cli: string }>(
  models: Model[],
  clis: { id: string; label: string }[],
): BrainGroup<Model>[] {
  const ids = [...new Set(models.map((model) => model.cli))]
  return ids.map((id) => ({
    cli: id,
    label:
      ids.length === 1
        ? null
        : (clis.find((cli) => cli.id === id)?.label ?? id),
    models: models.filter((model) => model.cli === id),
  }))
}
