import type { Pea } from "@edamame/shared/peas"
import type { SearchHit } from "@edamame/shared/thread"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { useDeferredValue } from "react"

import { ROW_PRESS } from "@/components/control-styles"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"
import { listTime } from "@/lib/time"

import { PeaRow } from "./pea-row"
import { snippetParts } from "./snippet-parts"

const HEADING_CLASS = "px-5 pt-3 pb-1 text-[20px] font-semibold"

interface SearchResultsProps {
  query: string
  peas: Pea[]
}

export function SearchResults({ query, peas }: SearchResultsProps) {
  const deferredQuery = useDeferredValue(query)
  const hits = useQuery({
    queryKey: QUERY_KEYS.search(deferredQuery),
    queryFn: async ({ signal }) => {
      // Wait for a pause in typing: a newer query cancels this one.
      await new Promise((resolve) => setTimeout(resolve, 180))
      signal.throwIfAborted()
      return api().search(deferredQuery)
    },
  })
  const named = peas.filter((pea) =>
    pea.name.toLowerCase().includes(query.toLowerCase()),
  )
  const isEmpty = named.length === 0 && hits.data?.length === 0

  return (
    <>
      {named.length > 0 && (
        <section>
          <h2 className={HEADING_CLASS}>Peas</h2>
          {named.map((pea) => (
            <PeaRow key={pea.id} pea={pea} isSelected={false} />
          ))}
        </section>
      )}
      {hits.isPending && <LoadingPeas label="Searching" />}
      {hits.isError && (
        <LoadError error={hits.error} onRetry={() => void hits.refetch()} />
      )}
      {hits.data && hits.data.length > 0 && (
        <section>
          <h2 className={HEADING_CLASS}>Messages</h2>
          {hits.data.map((hit) => (
            <HitRow
              key={hit.messageId}
              hit={hit}
              pea={peas.find((pea) => pea.id === hit.peaId)}
            />
          ))}
        </section>
      )}
      {isEmpty && (
        <p className="px-10 py-12 text-center text-[17px] text-muted-foreground">
          Nothing for “{query}”. Not even under the leaves.
        </p>
      )}
    </>
  )
}

function HitRow({ hit, pea }: { hit: SearchHit; pea: Pea | undefined }) {
  if (!pea) {
    return null
  }
  return (
    <Link
      to="/p/$peaId"
      params={{ peaId: pea.id }}
      search={{ at: hit.seq }}
      className={cn(ROW_PRESS, "flex items-center gap-3 px-5 py-2.5")}
    >
      <PeaAvatar seed={pea.avatarSeed} hue={pea.hue} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="flex justify-between gap-2 text-[15px]">
          <span className="truncate font-semibold">
            {hit.role === "user" ? `You to ${pea.name}` : pea.name}
          </span>
          <span className="shrink-0 text-muted-foreground">
            {listTime(hit.createdAt)}
          </span>
        </span>
        <span className="line-clamp-2 text-[15px] text-muted-foreground">
          {snippetParts(hit.snippet).map((part, index) =>
            part.isHit ? (
              <mark
                key={index}
                className="bg-transparent font-semibold text-tint"
              >
                {part.text}
              </mark>
            ) : (
              <span key={index}>{part.text}</span>
            ),
          )}
        </span>
      </span>
    </Link>
  )
}
