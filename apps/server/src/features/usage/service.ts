import type { UsagePeriod, UsageSummary } from "@edamame/shared/usage"
import { and, eq, gte, max, sql } from "drizzle-orm"

import type { Db } from "../../db/client"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import type { ReportProblem } from "../diagnostics/problem"
import type { PeasRepository } from "../peas/repository"
import type { SettingsService } from "../settings/service"
import { estimateCostUsd } from "./pricing"
import type { ResponseUsage } from "./response-usage"
import { periodStart, summarizeUsage, type UsageBucket } from "./summary"
import { usageEvents } from "./table"

/** Every timezone offset is a multiple of this. */
const BUCKET_MS = 15 * 60_000

export interface UsageSource {
  peaId: string
  peaName: string
  hue: number
  turnId: string
  kind: UsageBucket["kind"]
}

export interface UsageDeps {
  db: Db
  peas: PeasRepository
  settings: SettingsService
  bus: EventBus
  report: ReportProblem
}

export function createUsageService(deps: UsageDeps) {
  const { db, peas, settings, bus, report } = deps

  function buckets(since: number | null, peaId: string | null) {
    const bucketAt = sql<number>`${usageEvents.createdAt} / ${sql.raw(String(BUCKET_MS))} * ${sql.raw(String(BUCKET_MS))}`
    return db
      .select({
        peaId: usageEvents.peaId,
        model: usageEvents.model,
        kind: usageEvents.kind,
        bucketAt,
        requests: sql<number>`count(*)`,
        inputTokens: sql<number>`sum(${usageEvents.inputTokens})`,
        outputTokens: sql<number>`sum(${usageEvents.outputTokens})`,
        cacheReadTokens: sql<number>`sum(${usageEvents.cacheReadTokens})`,
        cacheWriteTokens: sql<number>`sum(${usageEvents.cacheWriteTokens})`,
        estCostUsd: sql<number>`sum(${usageEvents.estCostUsd})`,
      })
      .from(usageEvents)
      .where(
        and(
          since === null ? undefined : gte(usageEvents.createdAt, since),
          peaId === null ? undefined : eq(usageEvents.peaId, peaId),
        ),
      )
      .groupBy(
        usageEvents.peaId,
        usageEvents.model,
        usageEvents.kind,
        sql.raw("4"),
      )
  }

  /** Recorded names, overridden by the current name of living peas. */
  async function identities() {
    const recorded = await db
      .select({
        id: usageEvents.peaId,
        name: usageEvents.peaName,
        hue: usageEvents.hue,
        at: max(usageEvents.createdAt),
      })
      .from(usageEvents)
      .groupBy(usageEvents.peaId)
    return new Map(
      [...recorded, ...(await peas.list())].map(({ id, name, hue }) => [
        id,
        { name, hue },
      ]),
    )
  }

  return {
    async record(
      source: UsageSource,
      fallbackModel: string,
      { model, tokens }: ResponseUsage,
      request: { startedAt: number; status: number },
    ) {
      const usedModel = model ?? fallbackModel
      const now = Date.now()
      const row = {
        ...source,
        id: newId(),
        model: usedModel,
        inputTokens: tokens.inputTokens,
        outputTokens: tokens.outputTokens,
        cacheReadTokens: tokens.cacheReadTokens,
        cacheWriteTokens: tokens.cacheWrite5mTokens + tokens.cacheWrite1hTokens,
        estCostUsd: estimateCostUsd(usedModel, tokens),
        durationMs: now - request.startedAt,
        status: request.status,
        createdAt: now,
      }
      try {
        await db.insert(usageEvents).values(row)
      } catch (error) {
        const { peaId, turnId } = source
        const where = "usage.record"
        report({ kind: "internal_error", where, error, peaId, turnId })
        throw error
      }
      bus.publish({ type: "usage.changed", peaId: source.peaId })
    },

    async summary(
      period: UsagePeriod,
      peaId: string | null,
    ): Promise<UsageSummary> {
      const { timezone } = await settings.get()
      const now = Date.now()
      return summarizeUsage({
        period,
        peaId,
        now,
        timezone,
        buckets: await buckets(periodStart(period, now, timezone), peaId),
        identities: await identities(),
      })
    },
  }
}

export type UsageService = ReturnType<typeof createUsageService>
