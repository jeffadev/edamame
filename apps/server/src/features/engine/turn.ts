import { errorMessage } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { PeasRepository } from "../peas/repository"
import type { Roster } from "../peas/roster"
import type { PeaRow } from "../peas/table"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadService } from "../thread/service"
import type { ThreadRow } from "../thread/table"
import { AnswerWriter } from "./answer-writer"
import { BubbleWriter } from "./bubble-writer"
import type { CliTool, PromptImage } from "./cli"
import type { Clis } from "./clis"
import { unknownFailure } from "./failure"
import { createHandOver } from "./hand-over"
import type { TurnContext, TurnExtras } from "./turn-context"
import { TurnStream } from "./turn-stream"
import { createTurnWatch } from "./turn-watch"

/** What a pea hears when the other one read its message and left it at that. */
const NOTHING_TO_ADD = "(Read it, nothing to add.)"

export interface ToolContext {
  pea: PeaRow
  turnId: string
  /** The pea that gets the answer, when it is not the user. */
  askedBy: string | null
  signal: AbortSignal
  /** Screenshots to show with a tool call, by tool call id. */
  activityImages: Map<string, string>
}

export interface TurnRequest extends TurnExtras {
  turnId: string
  peaId: string
  /** "pea" is a question from another pea; `asked` has it. */
  kind: "chat" | "routine" | "pea"
  messages: ThreadRow[]
  abort: AbortController
  /** Whether it was the time limit that stopped it. */
  hasTimedOut: () => boolean
}

export interface TurnEnd {
  status: "ok" | "silent" | "error" | "stopped"
  reason?: string
  /** The answer for the pea that asked, if one did and it worked out. */
  reply?: string
}

export interface TurnOutcome extends TurnEnd {
  /** Whether the user saw anything of it. */
  hasOutput: boolean
  /** The segment it ran on, and how full that is now. */
  epoch: number
  contextTokens: number
  replayWasCut: boolean
  /** Texts the pea was handed while it worked and left without a reply. */
  unanswered: string[]
}

export interface TurnDeps {
  clis: Clis
  context: TurnContext
  peas: PeasRepository
  roster: Roster
  thread: ThreadService
  threadRepo: ThreadRepository
  buildTools: (context: ToolContext) => CliTool[]
  /** Whatever the turn was holding can go. */
  onTurnEnd: (peaId: string, turnId: string) => void
  report: ReportProblem
}

export function createTurnRunner(deps: TurnDeps) {
  const { clis, context, peas, roster, thread, threadRepo, report } = deps

  /** One CLI run: on the pea's live session, or on a fresh one. */
  async function attempt(
    request: TurnRequest,
    pea: PeaRow,
    images: PromptImage[],
  ) {
    const { turnId, messages, abort, kind, asked } = request
    const askedBy = asked?.by ?? null
    const answer = new AnswerWriter()
    const { sessionId, segmentPrompt, epoch } = pea
    const cli = clis.forModel(pea.model)
    const live = sessionId !== null && segmentPrompt !== null
    const systemPrompt = live
      ? segmentPrompt
      : await context.systemPrompt(pea, cli.runsOn)
    const envelope = await context.envelope(
      pea,
      turnId,
      messages,
      request,
      !live,
    )
    let contextTokens = pea.contextTokens
    let savingTokens = Promise.resolve()
    const activityImages = new Map<string, string>()
    const stream = new TurnStream({
      activityImages,
      thread,
      roster,
      peaId: pea.id,
      turnId,
      askedBy,
      writer: asked ? answer : new BubbleWriter(thread, pea.id, turnId),
      onSession: async (newSessionId) => {
        await peas.updateSegment(pea.id, epoch, {
          sessionId: newSessionId,
          segmentPrompt: systemPrompt,
        })
      },
    })
    const handOver = createHandOver({
      peaId: pea.id,
      signal: abort.signal,
      threadRepo,
      render: (texts) => context.incoming(texts, kind === "routine"),
      bubbleCount: () => stream.bubbleCount,
    })
    const watch = createTurnWatch({
      report,
      peaId: pea.id,
      turnId,
      context: { cli: cli.id, model: pea.model, turnKind: kind, live },
    })
    let thrown: { error: unknown } | null = null

    /** The CLI carries on when this fails, so nobody else would tell. */
    async function incoming() {
      try {
        return await handOver.incoming()
      } catch (error) {
        const where = "engine.hand_over"
        report({ kind: "internal_error", where, error, peaId: pea.id, turnId })
        throw error
      }
    }

    try {
      for await (const event of cli.converse({
        pea,
        turnId,
        // The tokens are this pea's own, spent on talking like any other.
        kind: kind === "pea" ? "chat" : kind,
        systemPrompt,
        prompt: envelope.text,
        images,
        resume: live ? sessionId : null,
        tools: deps.buildTools({
          pea,
          turnId,
          askedBy,
          signal: abort.signal,
          activityImages,
        }),
        abort,
        // What the user texts now is not for the pea that gets this answer.
        incoming: asked ? () => Promise.resolve(null) : incoming,
        onContextTokens: (tokens) => {
          contextTokens = tokens
          savingTokens = peas.updateSegment(pea.id, epoch, {
            contextTokens: tokens,
          })
        },
        onFacts: watch.learn,
      })) {
        // The CLI takes a moment to die; nothing it still says counts.
        if (abort.signal.aborted) {
          break
        }
        watch.saw(event)
        await stream.handle(event)
      }
      if (!stream.finished && !abort.signal.aborted) {
        stream.failure ??= unknownFailure(
          cli.label,
          `${cli.label} stopped early`,
        )
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        thrown = { error }
        stream.failure ??= unknownFailure(cli.label, errorMessage(error))
      }
    } finally {
      watch.end({
        wasStopped: abort.signal.aborted,
        hasTimedOut: request.hasTimedOut(),
        ...thrown,
      })
      await stream.close()
      await savingTokens
    }
    const unanswered = await handOver.close()
    const { replayWasCut } = envelope
    return {
      stream,
      answer,
      epoch,
      contextTokens,
      replayWasCut,
      live,
      unanswered,
    }
  }

  /**
   * Runs a turn to its end. If the live session turns out to be unusable
   * before anything was said, starts over on a fresh one: the transcript has
   * everything, so nothing is lost.
   */
  async function runAttempts(request: TurnRequest): Promise<TurnOutcome> {
    const { peaId, messages, abort } = request
    const startedAt = Date.now()
    const wasStopped = () => abort.signal.aborted
    const images = await context.images(messages)
    let result = await attempt(request, await roster.require(peaId), images)
    let failure = result.stream.failure
    if (
      failure?.worthRetrying &&
      !abort.signal.aborted &&
      !result.stream.hasOutput &&
      (result.live || images.length > 0)
    ) {
      console.warn(`Pea ${peaId} starts a fresh segment: ${failure.reason}`)
      await peas.resetSegment(peaId)
      const { code } = failure
      const { live } = result
      const pea = await roster.require(peaId)
      // Without images: a bad one would fail every time.
      result = await attempt(request, pea, [])
      failure = result.stream.failure
      report({
        kind: "turn_retried",
        where: "engine.turn",
        level: "warning",
        ownMessage: "A turn that failed at once was started over",
        context: {
          cli: clis.forModel(pea.model).id,
          model: pea.model,
          turnKind: request.kind,
          live,
          ...(code === undefined ? {} : { code }),
          ...(wasStopped() ? {} : { retryWorked: failure === null }),
        },
        peaId,
        turnId: request.turnId,
      })
    }
    if (!request.asked) {
      await peas.update(peaId, { lastTurnAt: startedAt })
    }
    const { epoch, contextTokens, replayWasCut, stream, unanswered } = result
    const { hasOutput } = stream
    const ending = {
      epoch,
      contextTokens,
      replayWasCut,
      hasOutput,
      unanswered,
    }
    if (abort.signal.aborted) {
      return { ...ending, status: "stopped" }
    }
    if (failure) {
      return { ...ending, status: "error", reason: failure.reason }
    }
    return {
      ...ending,
      status: stream.silent ? "silent" : "ok",
      ...(request.asked ? { reply: result.answer.text || NOTHING_TO_ADD } : {}),
      // Without a word can be fine, such as a tapback. Choosing silence is not.
      unanswered: stream.choseSilence ? unanswered : [],
    }
  }

  return async function runTurn(request: TurnRequest) {
    try {
      return await runAttempts(request)
    } finally {
      deps.onTurnEnd(request.peaId, request.turnId)
    }
  }
}

export type RunTurn = ReturnType<typeof createTurnRunner>
