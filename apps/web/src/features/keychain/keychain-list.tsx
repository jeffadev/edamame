import type { SavedLogin } from "@edamame/shared/logins"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { Group } from "@/components/grouped-list"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { SearchField } from "@/components/search-field"
import { savedLoginsQuery } from "@/lib/saved-logins-query"

import { DeleteLoginDialog } from "./delete-login-dialog"
import { findLogins, SEARCH_FROM } from "./find-logins"
import { LoginRow } from "./login-row"

export function KeychainList() {
  const logins = useQuery(savedLoginsQuery())
  // The login outlives `isOpen`, so its name stays while the dialog fades.
  const [asking, setAsking] = useState<{
    login: SavedLogin | null
    isOpen: boolean
  }>({ login: null, isOpen: false })

  return (
    <>
      {logins.data && (
        <Logins
          logins={logins.data}
          onDelete={(login) => {
            setAsking({ login, isOpen: true })
          }}
        />
      )}
      {logins.isPending && <LoadingPeas label="Loading your keychain" />}
      {logins.isError && !logins.data && (
        <LoadError error={logins.error} onRetry={() => void logins.refetch()} />
      )}
      {asking.login && (
        <DeleteLoginDialog
          login={asking.login}
          isOpen={asking.isOpen}
          onOpenChange={(isOpen) => {
            setAsking((current) => ({ ...current, isOpen }))
          }}
        />
      )}
    </>
  )
}

interface LoginsProps {
  logins: SavedLogin[]
  onDelete: (login: SavedLogin) => void
}

function Logins({ logins, onDelete }: LoginsProps) {
  const [query, setQuery] = useState("")
  if (logins.length === 0) {
    return (
      <EmptyState title="Nothing saved yet" seed="keychain-pea" isInline>
        When a pea needs to sign in somewhere, it asks you in the chat. Save it
        there and every pea can sign in with it, but none can read it.
      </EmptyState>
    )
  }
  const hasSearch = logins.length >= SEARCH_FROM
  // Deleting can take the field away; what was typed must not keep filtering.
  const shown = findLogins(logins, hasSearch ? query : "")
  return (
    <>
      <p className="px-4 pt-2 pb-1 text-[15px] text-pretty text-muted-foreground">
        Every pea can sign in with these, but none can read them.
      </p>
      {hasSearch && (
        <div className="pt-1.5">
          <SearchField
            label="Search your keychain"
            value={query}
            onChange={setQuery}
          />
        </div>
      )}
      {shown.length > 0 ? (
        <div className="pt-2">
          <Group>
            {shown.map((login) => (
              <LoginRow
                key={login.id}
                login={login}
                onDelete={() => {
                  onDelete(login)
                }}
              />
            ))}
          </Group>
        </div>
      ) : (
        <p className="px-6 py-12 text-center text-[17px] wrap-anywhere text-muted-foreground">
          No login for “{query.trim()}”.
        </p>
      )}
    </>
  )
}
