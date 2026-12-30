import type { UpdateSettingsInput } from "@edamame/shared/settings"

import { api } from "@/lib/api/client"
import { putSettings } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

/** Saves and shows what the server made of it. Says so if that fails. */
export function saveSettings(input: UpdateSettingsInput) {
  return runAction(async () => {
    putSettings(await api().updateSettings(input))
  })
}
