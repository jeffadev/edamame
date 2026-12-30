import {
  type UpdateSettingsInput,
  USER_NAME_MAX,
} from "@edamame/shared/settings"
import { useMemo, useState } from "react"

import { BrainSelect } from "@/components/brain-select"
import { FieldRow, RowInput, RowSelect } from "@/components/field-rows"
import { Group, Row } from "@/components/grouped-list"
import { Screen } from "@/components/screen"
import { useBrains } from "@/hooks/use-brains"
import { api } from "@/lib/api/client"
import { putSettings } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { signOut } from "@/lib/live/sync"
import { runAction } from "@/lib/run-action"

import { BehindTheScenes } from "./behind-the-scenes"
import { CliHealthGroup } from "./cli-health-group"
import { KeychainRow } from "./keychain-row"

function save(input: UpdateSettingsInput) {
  return runAction(async () => {
    putSettings(await api().updateSettings(input))
  })
}

export function SettingsScreen() {
  const settings = useLive((state) => state.settings)
  const brains = useBrains(settings?.defaultModel)
  const clis = useLive((state) => state.clis)
  const serverVersion = useLive((state) => state.serverVersion)
  const authRequired = useLive((state) => state.authRequired)
  const peaCount = useLive((state) => Object.keys(state.peas).length)
  const timezone = settings?.timezone ?? "UTC"
  const timezones = useMemo(
    () => [
      ...new Set([timezone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
    ],
    [timezone],
  )
  if (!settings) {
    return null
  }
  return (
    <Screen title="Settings">
      <Group
        title="You"
        footer="Peas use your timezone for the time, and for new routines."
      >
        <NameField key={settings.userName} userName={settings.userName} />
        <FieldRow label="Timezone">
          <RowSelect
            value={timezone}
            onChange={(event) => void save({ timezone: event.target.value })}
          >
            {timezones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </RowSelect>
        </FieldRow>
      </Group>
      <Group
        title="New peas"
        footer="You can change any pea’s brain on its contact card."
      >
        <FieldRow label="Brain">
          <BrainSelect
            brains={brains}
            value={settings.defaultModel}
            onChange={(defaultModel) => void save({ defaultModel })}
          />
        </FieldRow>
        <Row
          title="Peas so far"
          value={`${String(peaCount)} of ${String(settings.maxPeas)}`}
        />
      </Group>
      <KeychainRow />
      <CliHealthGroup clis={clis} />
      <BehindTheScenes />
      {authRequired && (
        <Group>
          <Row
            title="Sign out"
            tone="destructive"
            onClick={() => void runAction(signOut)}
          />
        </Group>
      )}
      <p className="pt-6 text-center text-[13px] text-muted-foreground">
        edamame {serverVersion}
      </p>
    </Screen>
  )
}

function NameField({ userName }: { userName: string }) {
  const [name, setName] = useState(userName)
  async function commit() {
    const next = name.trim()
    if (
      next === "" ||
      !(next === userName || (await save({ userName: next })))
    ) {
      setName(userName)
    }
  }
  return (
    <FieldRow label="Your name">
      <RowInput
        value={name}
        maxLength={USER_NAME_MAX}
        enterKeyHint="done"
        className="text-right text-tint"
        onChange={(event) => {
          setName(event.target.value)
        }}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur()
          }
        }}
      />
    </FieldRow>
  )
}
