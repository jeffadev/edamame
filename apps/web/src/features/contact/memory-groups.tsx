import type { Memory } from "@edamame/shared/memories"
import type { Pea } from "@edamame/shared/peas"
import { useQuery } from "@tanstack/react-query"
import { Pin } from "lucide-react"
import { useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { PeaMeter } from "@/components/pea-meter"
import { api } from "@/lib/api/client"
import { compactNumber, plural } from "@/lib/format"
import { QUERY_KEYS } from "@/lib/query-keys"
import { fullDate } from "@/lib/time"

import { AddButton } from "./add-button"
import { MemoryEditor } from "./memory-editor"

const KIND_LABELS: Record<Memory["kind"], string> = {
  fact: "Fact",
  preference: "Preference",
  person: "Person",
  project: "Project",
  note: "Note",
}
const SOURCE_LABELS: Record<Memory["source"], string> = {
  pea: "remembered",
  user: "added by you",
  auto: "picked up along the way",
}
const COLLAPSED_COUNT = 6

export function MemoryGroups({ pea }: { pea: Pea }) {
  const overview = useQuery({
    queryKey: QUERY_KEYS.memory(pea.id),
    queryFn: () => api().memory(pea.id),
  })
  const [isExpanded, setIsExpanded] = useState(false)
  const [editing, setEditing] = useState<{
    memory: Memory | null
    isOpen: boolean
    count: number
  }>({ memory: null, isOpen: false, count: 0 })

  function edit(memory: Memory | null) {
    setEditing(({ count }) => ({ memory, isOpen: true, count: count + 1 }))
  }

  if (!overview.data) {
    return (
      <Group title="Memory">
        {overview.isError ? (
          <LoadError
            error={overview.error}
            onRetry={() => void overview.refetch()}
          />
        ) : (
          <LoadingPeas label="Loading memory" />
        )}
      </Group>
    )
  }

  const { stats, digest, recentSummaries } = overview.data
  // Pinned first, then newest.
  const memories = overview.data.memories.toSorted(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  )
  const shown = isExpanded ? memories : memories.slice(0, COLLAPSED_COUNT)
  return (
    <>
      <Group
        title="Memory"
        footer={`When this fills up, ${pea.name} writes up what matters and carries on. Nothing is lost.`}
      >
        <div className="p-4">
          <PeaMeter
            label="Fresh in mind"
            value={stats.contextTokens / stats.rotateAtTokens}
            text={`${compactNumber(stats.contextTokens)} of ${compactNumber(stats.rotateAtTokens)} tokens`}
          />
        </div>
        <Row title="Messages" value={compactNumber(stats.messageCount)} />
        {stats.firstMessageAt !== null && (
          <Row title="Since" value={fullDate(stats.firstMessageAt)} />
        )}
        <Row title="Tidied up" value={plural(stats.segmentCount, "time")} />
      </Group>
      <StorySoFar
        digest={digest}
        summaries={recentSummaries.map((summary) => ({
          id: summary.id,
          text: summary.text,
          dates: `${fullDate(summary.fromAt)} to ${fullDate(summary.toAt)}`,
        }))}
      />
      <Group
        title={`Things ${pea.name} remembers`}
        action={
          <AddButton
            label="Add a memory"
            onClick={() => {
              edit(null)
            }}
          />
        }
      >
        {shown.map((memory) => (
          <Row
            key={memory.id}
            title={<span className="text-[15px]">{memory.text}</span>}
            detail={`${KIND_LABELS[memory.kind]}, ${SOURCE_LABELS[memory.source]}`}
            value={
              memory.pinned ? (
                <Pin aria-label="Pinned" className="size-4 text-tint" />
              ) : undefined
            }
            onClick={() => {
              edit(memory)
            }}
          />
        ))}
        {memories.length > COLLAPSED_COUNT && !isExpanded && (
          <Row
            title={`Show all ${String(memories.length)}`}
            tone="tint"
            onClick={() => {
              setIsExpanded(true)
            }}
          />
        )}
        {memories.length === 0 && (
          <Row
            title="Nothing yet"
            detail="Tell them something worth keeping, or add it here."
            onClick={() => {
              edit(null)
            }}
          />
        )}
      </Group>
      <MemoryEditor
        key={editing.count}
        peaId={pea.id}
        memory={editing.memory}
        isOpen={editing.isOpen}
        onClose={() => {
          setEditing((current) => ({ ...current, isOpen: false }))
        }}
      />
    </>
  )
}

interface StorySoFarProps {
  digest: string
  summaries: { id: string; text: string; dates: string }[]
}

function StorySoFar({ digest, summaries }: StorySoFarProps) {
  if (digest === "" && summaries.length === 0) {
    return null
  }
  return (
    <Group title="The story so far">
      {digest !== "" && (
        <p className="px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line select-text">
          {digest}
        </p>
      )}
      {summaries.map((summary) => (
        <div key={summary.id} className="px-4 py-3 text-[15px] select-text">
          <p className="mb-0.5 text-[13px] text-muted-foreground">
            {summary.dates}
          </p>
          <p className="leading-relaxed whitespace-pre-line">{summary.text}</p>
        </div>
      ))}
    </Group>
  )
}
