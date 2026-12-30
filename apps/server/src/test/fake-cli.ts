import type {
  AskRequest,
  Cli,
  ConverseRequest,
  TurnEvent,
} from "../features/engine/cli"
import { unknownFailure } from "../features/engine/failure"

type Script = (request: ConverseRequest) => AsyncGenerator<TurnEvent>

/** The id of every tool call in a script. */
export const CALL_ID = "call"

export function sessionStart(sessionId: string): TurnEvent {
  return { type: "session", sessionId }
}

export function* say(...chunks: string[]): Generator<TurnEvent> {
  for (const delta of chunks) {
    yield { type: "text", delta }
  }
  yield { type: "text_end" }
  yield { type: "step_end" }
}

/** A tool call: asked for, that answer over, result. */
export function* useTool(
  name: string,
  input: object,
  output: string,
): Generator<TurnEvent> {
  yield { type: "tool_start", id: CALL_ID, name, input }
  yield { type: "step_end" }
  yield { type: "tool_end", id: CALL_ID, ok: true, output }
}

export function success(): TurnEvent {
  return { type: "finished" }
}

export function failure(error: string): TurnEvent {
  return { type: "failed", failure: unknownFailure("Fake", error) }
}

/** Two CLIs that follow one script and remember what they were asked. */
export function createFakeCli() {
  const turns: ConverseRequest[] = []
  const questions: AskRequest[] = []
  async function* greet(request: ConverseRequest) {
    await Promise.resolve()
    yield sessionStart(`session-${request.pea.id}`)
    yield* say("hello")
    yield success()
  }
  const script: Script = greet
  const fake = {
    script,
    turns,
    questions,
    /** Whether the first CLI is signed in. The other one always is. */
    loggedIn: true,
    answer: '{"name":"Mabel","tagline":"t","personality":"p","hue":90}',
  }
  const usable = {
    installed: true,
    version: "1.2.3",
    loggedIn: true,
    hint: null,
  }
  const cli: Cli = {
    id: "claude",
    label: "Fake",
    runsOn: "a script, made for tests",
    smallModel: "claude-haiku-5-5",
    health: () =>
      Promise.resolve({
        id: "claude",
        label: "Fake",
        ...usable,
        loggedIn: fake.loggedIn,
      }),
    forget: () => Promise.resolve(),
    converse(request) {
      turns.push(request)
      return fake.script(request)
    },
    ask(request) {
      questions.push(request)
      return Promise.resolve(fake.answer)
    },
  }
  const other: Cli = {
    ...cli,
    id: "codex",
    label: "Other",
    smallModel: "gpt-6-luna",
    health: () => Promise.resolve({ id: "codex", label: "Other", ...usable }),
  }
  return { fake, clis: { claude: cli, codex: other } }
}
