import { Screen } from "@/components/screen"

import { CardsGroup } from "./cards-group"
import { KeychainList } from "./keychain-list"

export function KeychainScreen() {
  return (
    <Screen
      title="Keychain"
      back={{ to: "/settings", label: "Back to Settings" }}
    >
      <CardsGroup />
      <h2 className="px-4 pt-8 text-[13px] text-muted-foreground">Logins</h2>
      <KeychainList />
    </Screen>
  )
}
