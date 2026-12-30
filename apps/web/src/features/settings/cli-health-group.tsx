import type { CliHealth } from "@edamame/shared/settings"
import { cn } from "cn"

import { Group, Row } from "@/components/grouped-list"

function healthText({ label, installed, loggedIn }: CliHealth) {
  if (!installed) {
    return {
      title: `${label} CLI isn’t installed`,
      detail: "Its peas can’t think without it. Install it on the server.",
    }
  }
  if (!loggedIn) {
    return {
      title: `${label} CLI is signed out`,
      detail: "Its peas can’t think until you sign in on the server.",
    }
  }
  return { title: `${label} CLI is ready`, detail: "Installed and signed in." }
}

/** One row per CLI the server knows. */
export function CliHealthGroup({ clis }: { clis: CliHealth[] }) {
  if (clis.length === 0) {
    return null
  }
  return (
    <Group title="What the peas run on">
      {clis.map((cli) => (
        <CliRow key={cli.id} cli={cli} />
      ))}
    </Group>
  )
}

function CliRow({ cli }: { cli: CliHealth }) {
  const isHealthy = cli.installed && cli.loggedIn
  const { title, detail } = healthText(cli)
  return (
    <Row
      icon={
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            isHealthy ? "bg-tint" : "bg-destructive",
          )}
        />
      }
      title={title}
      detail={cli.hint ?? detail}
      value={cli.version ?? undefined}
    />
  )
}
