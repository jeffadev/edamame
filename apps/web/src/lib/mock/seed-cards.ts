import type { SavedCard } from "@edamame/shared/cards"

import { DAY } from "./seed-peas"

export function seedCards(now: number): SavedCard[] {
  const year = new Date(now).getFullYear()
  const base = { asksFirst: true, updatedAt: now, sites: [] }
  return [
    {
      ...base,
      id: "card-everyday",
      label: "Everyday",
      brand: "Visa",
      last4: "4242",
      expMonth: 8,
      expYear: year + 2,
      sites: ["greengrocer.example", "seedswap.example"],
      createdAt: now - 90 * DAY,
      lastUsedAt: now - 2 * DAY,
    },
    {
      ...base,
      id: "card-treats",
      label: "Treats",
      brand: "Mastercard",
      last4: "5100",
      expMonth: 1,
      expYear: year + 4,
      createdAt: now - 12 * DAY,
      lastUsedAt: null,
    },
  ]
}
