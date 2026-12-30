import type { UsagePeriod, UsageSummary } from "@edamame/shared/usage"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { Group, Row } from "@/components/grouped-list"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { Screen } from "@/components/screen"
import { SegmentedControl } from "@/components/segmented-control"
import { compactNumber, estimatedCost } from "@/lib/format"
import { useLive } from "@/lib/live/store"

import { DailyChart } from "./daily-chart"
import { PeaBars } from "./pea-bars"
import { DEFAULT_PERIOD, usageQuery } from "./queries"
import { ShareRows } from "./share-rows"

const PERIOD_OPTIONS: { value: UsagePeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "all", label: "All time" },
]

const KIND_LABELS: Record<UsageSummary["byKind"][number]["kind"], string> = {
  chat: "Chatting",
  routine: "Routines",
  memory: "Remembering",
  naming: "Naming",
  other: "Odds and ends",
}

export function UsageScreen() {
  const [period, setPeriod] = useState<UsagePeriod>(DEFAULT_PERIOD)
  const usage = useQuery({
    ...usageQuery(period),
    placeholderData: keepPreviousData,
  })
  return (
    <Screen title="Usage">
      <SegmentedControl
        label="Period"
        options={PERIOD_OPTIONS}
        value={period}
        onChange={setPeriod}
      />
      {usage.data ? (
        <div className={cn(usage.isPlaceholderData && "opacity-60")}>
          <UsageDetails usage={usage.data} />
        </div>
      ) : usage.isError ? (
        <LoadError error={usage.error} onRetry={() => void usage.refetch()} />
      ) : (
        <LoadingPeas label="Counting tokens" />
      )}
    </Screen>
  )
}

function UsageDetails({ usage }: { usage: UsageSummary }) {
  const models = useLive((state) => state.models)
  const { totals } = usage
  if (totals.requests === 0) {
    return (
      <EmptyState title="Nothing used" seed="calm-pea-1">
        The peas have been photosynthesising. Send one a message and it’ll show
        up here.
      </EmptyState>
    )
  }
  return (
    <>
      <div className="pt-7 pb-1 text-center">
        <p className="text-[52px] leading-none font-bold tracking-tight">
          {compactNumber(totals.totalTokens)}
        </p>
        <p className="mt-1.5 text-[15px] text-muted-foreground">
          tokens over {totals.requests.toLocaleString()} requests
        </p>
        <p className="mt-0.5 text-[15px] text-muted-foreground">
          about {estimatedCost(totals.estCostUsd)}, estimated
        </p>
      </div>
      {usage.daily.length > 1 && (
        <Group title="Day by day">
          <DailyChart days={usage.daily} />
        </Group>
      )}
      <Group title="By pea">
        <PeaBars rows={usage.byPea} />
      </Group>
      <Group title="By brain">
        <ShareRows
          rows={usage.byModel.map((row) => ({
            key: row.model,
            label:
              models.find((model) => model.id === row.model)?.label ??
              row.model,
            totals: row.totals,
          }))}
        />
      </Group>
      <Group title="What for">
        <ShareRows
          rows={usage.byKind.map((row) => ({
            key: row.kind,
            label: KIND_LABELS[row.kind],
            totals: row.totals,
          }))}
        />
      </Group>
      <Group
        title="Kinds of token"
        footer="Costs are estimates at list prices. A subscription isn’t billed per token, so treat them as a sense of scale."
      >
        <Row
          title="Read from cache"
          value={compactNumber(totals.cacheReadTokens)}
        />
        <Row
          title="Saved to cache"
          value={compactNumber(totals.cacheWriteTokens)}
        />
        <Row title="Input" value={compactNumber(totals.inputTokens)} />
        <Row title="Output" value={compactNumber(totals.outputTokens)} />
      </Group>
    </>
  )
}
