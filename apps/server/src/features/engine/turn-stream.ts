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
/** Posts a text of its own, which counts as one the turn sent. */
const TEXT_TOOL = "text_user"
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
  tool: string
  failedTitle: string | null
}

/**
 * Turns what the CLI streams during one turn into thread items and status.
 *
 * Only what the pea writes after its last tool call is its reply. What it
 * writes before a tool call is thinking aloud ("ok, got the file"), so text is
 * held until the turn shows which of the two it was, and nobody sees a reply
 * being written.
 */
export class TurnStream {
  /** Running activities by tool call id. */
  private readonly activities = new Map<string, RunningActivity>()
  private activityCount = 0
  /** The text that is being written. */
  private text = ""
  /** What the pea wrote since its last tool call. */
  private texts: string[] = []
  /** What it wrote in the answer that asked for the last tools. */
  private aside: string[] = []
  private haveToolsEnded = false
  /** Texts it sent with a tool. */
  private textsSent = 0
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
    return this.bubbles.count + this.textsSent
  }

  /** Whether the user has seen anything from this turn. */
  get hasOutput() {
    return this.bubbleCount > 0 || this.activityCount > 0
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
        this.text += event.delta
        break
      case "text_end":
        this.endText()
        break
      case "step_end":
        await this.backToThinking()
        break
      case "tool_start":
        this.setAside()
        await this.startActivity(event.id, event.name, event.input)
        break
      case "tool_end":
        this.haveToolsEnded = true
        await this.endActivity(event.id, event.ok, event.output)
        await this.backToThinking()
        break
      case "finished":
        this.finished = true
        // A CLI may call a turn finished after saying what went wrong in it.
        if (this.failure === null) {
          await this.reply()
        }
        break
      case "failed":
        this.failure = event.failure
        break
    }
  }

  private endText() {
    if (this.text.trim() !== "") {
      this.texts.push(this.text)
    }
    this.text = ""
  }

  /** A tool call follows, so what was written was not the reply. */
  private setAside() {
    this.endText()
    // Tools asked for side by side belong to one answer, and so to its text.
    if (this.texts.length > 0 || this.haveToolsEnded) {
      this.aside = this.texts
    }
    this.texts = []
    this.haveToolsEnded = false
  }

  /**
   * Sends what the pea wrote last. A pea that answers and then calls one more
   * tool, say to remember something, has nothing left to add after it: then
   * what it wrote with that call is the reply, rather than no word at all.
   */
  private async reply() {
    this.endText()
    const hasSaid = this.texts.length > 0 || this.bubbleCount > 0
    for (const text of hasSaid ? this.texts : this.aside) {
      await this.bubbles.write(text)
    }
    this.texts = []
    this.aside = []
  }

  /** Leaves nothing running, however the turn ended. */
  async close() {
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
    this.activities.set(callId, { id, tool, failedTitle: failed })
    await roster.setTurn(peaId, status, doing)
  }

  private async endActivity(callId: string, ok: boolean, output: string) {
    const activity = this.activities.get(callId)
    if (!activity) {
      return
    }
    this.activities.delete(callId)
    const { id, tool, failedTitle } = activity
    this.textsSent += ok && tool === TEXT_TOOL ? 1 : 0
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
