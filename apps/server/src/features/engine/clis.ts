import {
  type CliId,
  cliOfModel,
  CLIS,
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

  return {
    get: (id: CliId) => adapters[id],
    forModel,
    /** In the order of `CLIS`. */
    list,
    health: () => Promise.all(list().map((cli) => cli.health())),
    /** A session id means nothing to any CLI but the one that made it. */
    canShareSession: (one: PeaModel, other: PeaModel) =>
      forModel(one) === forModel(other),
  }
}

export type Clis = ReturnType<typeof createClis>
