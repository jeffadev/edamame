import type { ThreadItem } from "@edamame/shared/thread"

import type { Step, ToolStep } from "./scripts"
import { activityItem, messageItem } from "./thread-builder"
import type { MockWorld } from "./world"

const THINK_MS = 1500
const BETWEEN_BUBBLES_MS = 550
const CHUNK_MS = 55
const WORD_PATTERN = /\S+\s*/g
const BUBBLE_BREAK = /\n\n(?![-\d])/

class Stopped extends Error {}

/** Plays scripted replies as the event sequences the real server sends. */
export class MockTurns {
  private readonly world: MockWorld
  private readonly running = new Map<string, AbortController>()
  private readonly waiting = new Map<string, Step[][]>()

  constructor(world: MockWorld) {
    this.world = world
  }

  /** One turn at a time per pea: more replies wait their turn. */
  play(peaId: string, steps: Step[]) {
    if (this.running.has(peaId)) {
      const queue = this.waiting.get(peaId) ?? []
      this.waiting.set(peaId, [...queue, steps])
      return
    }
    void this.runTurn(peaId, steps)
  }

  stop(peaId: string) {
    this.waiting.delete(peaId)
    this.running.get(peaId)?.abort()
  }

  private async runTurn(peaId: string, steps: Step[]) {
    const controller = new AbortController()
    this.running.set(peaId, controller)
    const { signal } = controller
    try {
      this.world.patchPea(peaId, { status: "thinking", statusDetail: null })
      await pause(THINK_MS, signal)
      for (const step of steps) {
        await this.playStep(peaId, step, signal)
      }
    } catch (error) {
      if (!(error instanceof Stopped)) {
        console.warn("Mock turn failed", error)
      }
    }
    this.running.delete(peaId)
    if (this.world.computer.screenUserPeaId === peaId) {
      this.world.setComputer({ screenUserPeaId: null })
    }
    if (!this.world.peas.has(peaId)) {
      return
    }
    this.world.patchPea(peaId, { status: "idle", statusDetail: null })
    this.world.emit({ type: "usage.changed", peaId })
    const [next, ...rest] = this.waiting.get(peaId) ?? []
    this.waiting.set(peaId, rest)
    if (next) {
      this.play(peaId, next)
    }
  }

  private async playStep(peaId: string, step: Step, signal: AbortSignal) {
    if (step.type === "tool") {
      await this.useTool(peaId, step, signal)
    } else if (step.type === "react") {
      this.react(peaId, step.emoji)
    } else {
      for (const text of step.text.split(BUBBLE_BREAK)) {
        await this.typeBubble(peaId, text, signal)
        await pause(BETWEEN_BUBBLES_MS, signal)
      }
    }
  }

  private async typeBubble(peaId: string, text: string, signal: AbortSignal) {
    this.world.patchPea(peaId, { status: "typing", statusDetail: null })
    const item = messageItem(peaId, {
      role: "pea",
      text: "",
      status: "streaming",
    })
    if (item.type !== "message") {
      return
    }
    this.world.putItem(peaId, item)
    let typed = ""
    const finish = (status: "complete" | "stopped") => {
      const message = { ...item.message, text: typed, status }
      this.world.putItem(peaId, { ...item, message })
      this.world.patchPea(peaId, {
        lastMessage: { text: typed, role: "pea", createdAt: message.createdAt },
        unreadCount: this.world.getPea(peaId).unreadCount + 1,
      })
    }
    try {
      for (const delta of text.match(WORD_PATTERN) ?? []) {
        await pause(CHUNK_MS, signal)
        typed += delta
        this.world.emit({
          type: "message.delta",
          peaId,
          messageId: item.message.id,
          delta,
        })
      }
      finish("complete")
    } catch (error) {
      finish("stopped")
      throw error
    }
  }

  private async useTool(peaId: string, step: ToolStep, signal: AbortSignal) {
    const { kind, tool, title, input, output } = step
    this.world.patchPea(peaId, {
      status: step.status,
      statusDetail: step.detail,
    })
    if (step.imageUrl !== undefined) {
      this.world.setComputer({ screenUserPeaId: peaId })
      this.world.picture = step.imageUrl
    }
    const item = activityItem(peaId, {
      kind,
      tool,
      title,
      input,
      status: "running",
      endedAt: null,
    })
    this.world.putItem(peaId, item)
    const finish = (
      status: "ok" | "error",
      outputPreview: string,
      imageUrl: string | null = null,
    ) => {
      if (item.type === "activity") {
        const ended = { status, outputPreview, imageUrl, endedAt: Date.now() }
        this.world.putItem(peaId, {
          ...item,
          activity: { ...item.activity, ...ended },
        })
      }
    }
    try {
      await pause(step.ms, signal)
      finish("ok", output, step.imageUrl)
      this.world.patchPea(peaId, { status: "thinking", statusDetail: null })
      await pause(BETWEEN_BUBBLES_MS, signal)
    } catch (error) {
      finish("error", "Stopped.")
      throw error
    }
  }

  private react(
    peaId: string,
    emoji: Extract<Step, { emoji: string }>["emoji"],
  ) {
    const latest = this.world.threads
      .get(peaId)
      ?.findLast((item) => isFromUser(item))
    if (latest?.type === "message") {
      const { message } = latest
      const kept = message.reactions.filter((reaction) => reaction.by !== "pea")
      const reaction = { emoji, by: "pea" as const, createdAt: Date.now() }
      this.world.putItem(peaId, {
        ...latest,
        message: { ...message, reactions: [...kept, reaction] },
      })
    }
  }
}

function isFromUser(item: ThreadItem) {
  return item.type === "message" && item.message.role === "user"
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Stopped())
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Stopped())
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal.addEventListener("abort", onAbort, { once: true })
  })
}
