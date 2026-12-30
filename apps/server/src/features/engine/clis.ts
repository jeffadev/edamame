import {
  type CliId,
  cliOfModel,
  CLIS,
  DEFAULT_PEA_MODEL,
  PEA_MODELS,
  type PeaModel,
} from "@edamame/shared/models"

import type { Cli } from "./cli"

/** Every CLI edamame knows. A pea runs on the one its model belongs to. */
export function createClis(adapters: Record<CliId, Cli>) {
  function forModel(model: PeaModel) {
    return adapters[cliOfModel(model)]
  }

  function list() {
    return CLIS.map(({ id }) => adapters[id])
  }

  function health() {
    return Promise.all(list().map((cli) => cli.health()))
  }

  return {
    get: (id: CliId) => adapters[id],
    forModel,
    /** In the order of `CLIS`. */
    list,
    health,

    /**
     * For new peas when nobody chose. Only somebody whose usual CLI is not
     * signed in, while another one is, gets a model of that other one.
     */
    async defaultModel(): Promise<PeaModel> {
      const usable = (await health())
        .filter(({ installed, loggedIn }) => installed && loggedIn)
        .map(({ id }) => id)
      if (usable.includes(cliOfModel(DEFAULT_PEA_MODEL))) {
        return DEFAULT_PEA_MODEL
      }
      const other = PEA_MODELS.find(({ cli }) => usable.includes(cli))
      return other?.id ?? DEFAULT_PEA_MODEL
    },

    /** A session id means nothing to any CLI but the one that made it. */
    canShareSession: (one: PeaModel, other: PeaModel) =>
      forModel(one) === forModel(other),
  }
}

export type Clis = ReturnType<typeof createClis>
