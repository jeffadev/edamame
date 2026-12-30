import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { expect } from "bun:test"

import type { ConverseRequest, TurnEvent } from "../features/engine/cli"
import { createTestApp, outline } from "./app"
import { say, sessionStart, success } from "./fake-cli"

type Script = (request: ConverseRequest) => AsyncGenerator<TurnEvent>

let calls = 0

/** One tool call as a CLI does it. The result lands in `results`. */
export async function* use(
  request: ConverseRequest,
  name: string,
  input: Record<string, unknown>,
  results: string[] = [],
): AsyncGenerator<TurnEvent> {
  const id = `call-${String(++calls)}`
  yield { type: "tool_start", id, name, input }
  yield { type: "step_end" }
  const tool = request.tools.find((candidate) => candidate.name === name)
  const result = await tool?.run(input, id)
  const block = result?.content[0]
  const output = block?.type === "text" ? block.text : ""
  results.push(output)
  yield { type: "tool_end", id, ok: result?.isError === false, output }
}

export function untilAborted({ abort: { signal } }: ConverseRequest) {
  return new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => {
      reject(new Error("aborted"))
    })
  })
}

export async function* answer(text: string): AsyncGenerator<TurnEvent> {
  await Promise.resolve()
  yield* say(text)
}

/** Peas by name, each with a script of its own. */
export async function setup(
  names: string[],
  env: Record<string, string> = { EDAMAME_MAX_CONCURRENT_TURNS: "1" },
) {
  const t = await createTestApp(env)
  const peas: Record<string, Pea> = {}
  for (const name of names) {
    peas[name] = await t.sprout({ name })
    await t.call("POST", API.peaRead(peas[name].id))
  }
  const scripts: Record<string, Script> = {}
  t.fake.turns.length = 0
  t.fake.script = async function* (request) {
    yield sessionStart(`s-${request.pea.name}`)
    yield* scripts[request.pea.name]?.(request) ?? answer("hm")
    yield success()
  }
  function id(name: string) {
    return peas[name]?.id ?? ""
  }
  return {
    ...t,
    id,
    scripts,
    results: [] as string[],
    /** What a pea was told, turn by turn. */
    prompts: (name: string) =>
      t.fake.turns
        .filter((turn) => turn.pea.name === name)
        .map((turn) => turn.prompt),
    async talk(name: string) {
      await t.send(id(name), "go")
      await t.idle(id(name))
    },
    async thread(name: string) {
      return outline(await t.items(id(name))).slice(1)
    },
    async until(done: () => boolean) {
      for (let tries = 0; !done(); tries++) {
        expect(tries).toBeLessThan(400)
        await Bun.sleep(5)
      }
    },
  }
}

type Setup = Awaited<ReturnType<typeof setup>>

/** Mabel's script: asks, then tells the user she is done. */
export function asks(
  { results }: Pick<Setup, "results">,
  ...to: string[]
): Script {
  return async function* (request) {
    for (const pea of to) {
      const input = { pea, message: `What about it, ${pea}?` }
      yield* use(request, "pea_message", input, results)
    }
    yield* say("done")
  }
}
