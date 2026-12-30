import { cn } from "cn"
import { SquarePen } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { SearchField } from "@/components/search-field"
import { Button } from "@/components/ui/button"

import { ListToolbar } from "./list-toolbar"
import { PeaRow } from "./pea-row"
import { PinnedPeas } from "./pinned-peas"
import { SearchResults } from "./search-results"
import { useSortedPeas } from "./use-sorted-peas"

interface PeaListProps {
  selectedId: string | undefined
  onSprout: () => void
}

export function PeaList({ selectedId, onSprout }: PeaListProps) {
  const { pinned, others, all } = useSortedPeas()
  const [query, setQuery] = useState("")
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [isTitleHidden, setIsTitleHidden] = useState(false)

  useEffect(() => {
    const title = titleRef.current
    if (!title) {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsTitleHidden(entry ? !entry.isIntersecting : false)
      },
      { rootMargin: "-70px 0px 0px 0px" },
    )
    observer.observe(title)
    return () => {
      observer.disconnect()
    }
  }, [])

  const isSearching = query.trim() !== ""
  return (
    <nav aria-label="Peas" className="relative h-full">
      <ListToolbar isTitleShown={isTitleHidden}>
        <button
          type="button"
          aria-label="Sprout a new pea"
          onClick={onSprout}
          className="flex size-11 items-center justify-center rounded-full text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
        >
          <SquarePen className="size-6" />
        </button>
      </ListToolbar>
      <div className="h-full scroll-area pt-[calc(var(--safe-top)+3.25rem)] pb-[calc(var(--safe-bottom)+1rem)]">
        <h1
          ref={titleRef}
          className="px-4 pt-1 text-[34px] leading-tight font-bold tracking-tight"
        >
          Peas
        </h1>
        <div className="px-4 pt-1.5 pb-2.5">
          <SearchField
            label="Search peas and messages"
            value={query}
            onChange={setQuery}
          />
        </div>
        {isSearching ? (
          <SearchResults query={query.trim()} peas={all} />
        ) : (
          <>
            {pinned.length > 0 && (
              <PinnedPeas peas={pinned} selectedId={selectedId} />
            )}
            <ul className={cn("wide:px-2")}>
              {others.map((pea) => (
                <li key={pea.id}>
                  <PeaRow pea={pea} isSelected={pea.id === selectedId} />
                </li>
              ))}
            </ul>
            {all.length === 0 && (
              <EmptyState
                title="No peas yet"
                action={
                  <Button className="mt-2 h-11 px-6" onClick={onSprout}>
                    Sprout a pea
                  </Button>
                }
              >
                Sprout one and it’ll say hello.
              </EmptyState>
            )}
          </>
        )}
      </div>
    </nav>
  )
}

/** The right-hand pane on a wide screen before anything is picked. */
export function NoPeaSelected() {
  return (
    <EmptyState title="Pick a pea" seed="waiting-pea-3">
      They’re all good listeners.
    </EmptyState>
  )
}
