import type { Settings } from "@edamame/shared/settings"

import { FieldRow } from "@/components/field-rows"
import { Group, Row } from "@/components/grouped-list"
import { Switch } from "@/components/ui/switch"

import { saveSettings } from "./save-settings"

const SHARE_LABEL = "Share error reports"

/** What went wrong lately, and whether the makers may hear of it. */
export function ProblemsGroup({
  settings: { canShareDiagnostics, shareDiagnostics },
}: {
  settings: Pick<Settings, "canShareDiagnostics" | "shareDiagnostics">
}) {
  return (
    <Group
      title="When something breaks"
      footer={
        canShareDiagnostics
          ? "When this is on, each new problem sends a short report to PostHog under a random id: what broke, where in the code, and the versions and model involved. Never your messages, names, what your peas do, or anything from your keychain."
          : "Sharing isn’t set up in this install, so problems are only kept on your own machine."
      }
    >
      <Row title="Recent problems" to="/settings/problems" hasChevron />
      {canShareDiagnostics ? (
        <FieldRow label={SHARE_LABEL}>
          <Switch
            checked={shareDiagnostics}
            onCheckedChange={(share) =>
              void saveSettings({ shareDiagnostics: share })
            }
            className="ml-auto"
          />
        </FieldRow>
      ) : (
        <Row title={SHARE_LABEL} value="Not available" />
      )}
    </Group>
  )
}
