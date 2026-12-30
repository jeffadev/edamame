import { PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

import { trimMiddle } from "../../lib/text"
import { matchPeas } from "../peas/match"
import type { Roster } from "../peas/roster"
import type { ThreadService } from "../thread/service"
import type { TextWriter } from "./bubble-writer"
import type { TurnEvent } from "./cli"
import { describeTool, talkingWith } from "./describe-tool"
import type { Failure } from "./failure"

const OUTPUT_PREVIEW_CHARS = 6000
const STOPPED_OUTPUT = "Stopped"

export interface TurnStreamDeps {
  thread: ThreadService
  roster: Roster
  peaId: string
  turnId: string
  /** Screenshots tools took, by tool call id. */
  activityImages: Map<string, string>
  onSession: (sessionId: string) => Promise<void>
  /** Where its text goes: the thread, or the pea that asked. */
  writer: TextWriter
  /** The pea this turn answers, if it is not the user. */
  askedBy: string | null
}

interface RunningActivity {
  id: string
  failedTitle: string | null
}

/** Turns what the CLI streams during one turn into thread items and status. */
export class TurnStream {
  /** Running activities by tool call id. */
  private readonly activities = new Map<string, RunningActivity>()
  private activityCount = 0
  failure: Failure | null = null
  finished = false

  constructor(private readonly deps: TurnStreamDeps) {}

  private get bubbles() {
    return this.deps.writer
  }

  get silent() {
    return this.bubbles.silent && this.bubbles.count === 0
  }

  /** The pea answered with the silent marker, maybe after saying something. */
  get choseSilence() {
    return this.bubbles.silent
  }

  get bubbleCount() {
    return this.bubbles.count
  }

  /** Whether the user has seen anything from this turn. */
  get hasOutput() {
    return this.bubbles.count > 0 || this.activityCount > 0
  }

  async handle(event: TurnEvent) {
    switch (event.type) {
      case "session":
        await this.deps.onSession(event.sessionId)
        break
      case "text":
        if (this.deps.askedBy === null) {
          await this.deps.roster.setTurn(this.deps.peaId, "typing")
        }
        await this.bubbles.push(event.delta)
        break
      case "text_end":
        await this.bubbles.end()
        break
      case "step_end":
        await this.backToThinking()
        break
      case "tool_start":
        await this.startActivity(event.id, event.name, event.input)
        break
      case "tool_end":
        await this.endActivity(event.id, event.ok, event.output)
        await this.backToThinking()
        break
      case "finished":
        this.finished = true
        break
      case "failed":
        this.failure = event.failure
        break
    }
  }

  /** Leaves nothing streaming or running, however the turn ended. */
  async close() {
    await this.bubbles.stop()
    for (const { id, failedTitle } of this.activities.values()) {
      await this.deps.thread.endActivity(id, {
        status: "error",
        outputPreview: STOPPED_OUTPUT,
        ...(failedTitle === null ? {} : { title: failedTitle }),
      })
    }
    this.activities.clear()
  }

  /** The pea it means, by the name everyone knows: "senna" is Senna. */
  private async withFullName(input: unknown) {
    if (typeof input !== "object" || input === null || !("pea" in input)) {
      return input
    }
    const all = await this.deps.roster.list()
    const [found, ...more] = matchPeas(all, String(input.pea))
    return found && more.length === 0 ? { ...input, pea: found.name } : input
  }

  private async startActivity(callId: string, name: string, given: unknown) {
    const { thread, roster, peaId, turnId } = this.deps
    const input =
      name === PEA_MESSAGE_TOOL ? await this.withFullName(given) : given
    const { tool, kind, title, status, doing, failed } = describeTool(
      name,
      input,
    )
    this.activityCount += 1
    const activity = { tool, kind, title, input }
    const id = await thread.startActivity(peaId, turnId, activity)
    this.activities.set(callId, { id, failedTitle: failed })
    await roster.setTurn(peaId, status, doing)
  }

  private async endActivity(callId: string, ok: boolean, output: string) {
    const activity = this.activities.get(callId)
    if (!activity) {
      return
    }
    this.activities.delete(callId)
    const { id, failedTitle } = activity
    await this.deps.thread.endActivity(id, {
      status: ok ? "ok" : "error",
      outputPreview: trimMiddle(output, OUTPUT_PREVIEW_CHARS),
      imageUrl: this.deps.activityImages.get(callId) ?? null,
      ...(ok || failedTitle === null ? {} : { title: failedTitle }),
    })
  }

  /** Unless a tool is running: its status outlives the message it came in. */
  private async backToThinking() {
    const { roster, peaId, askedBy } = this.deps
    if (this.activities.size === 0) {
      await roster.setTurn(peaId, "thinking", talkingWith(askedBy))
    }
  }
}
