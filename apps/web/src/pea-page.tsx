import { getRouteApi } from "@tanstack/react-router"

import { TEXT_BUTTON } from "@/components/control-styles"
import { EmptyState } from "@/components/empty-state"
import { ContactCard } from "@/features/contact/contact-card"
import { ThreadScreen } from "@/features/thread/thread-screen"
import { useLive } from "@/lib/live/store"

const Route = getRouteApi("/p/$peaId")

/** The one page that joins two features: a thread and its contact card. */
export function PeaPage() {
  const { peaId } = Route.useParams()
  const { at, card } = Route.useSearch()
  const navigate = Route.useNavigate()
  const pea = useLive((state) => state.peas[peaId])

  if (!pea) {
    return (
      <EmptyState
        title="No pea here"
        seed="lost-pea-2"
        action={
          <button
            type="button"
            onClick={() => void navigate({ to: "/" })}
            className={TEXT_BUTTON}
          >
            Back to your peas
          </button>
        }
      >
        They may have been composted.
      </EmptyState>
    )
  }
  return (
    <>
      <ThreadScreen
        key={pea.id}
        pea={pea}
        at={at}
        onOpenCard={() => void navigate({ search: { card: true } })}
      />
      <ContactCard
        key={`card-${pea.id}`}
        pea={pea}
        isOpen={card === true}
        onClose={() => void navigate({ search: {}, replace: true })}
        onOpenPea={(otherId) =>
          void navigate({ to: "/p/$peaId", params: { peaId: otherId } })
        }
        onComposted={() => void navigate({ to: "/", replace: true })}
      />
    </>
  )
}
