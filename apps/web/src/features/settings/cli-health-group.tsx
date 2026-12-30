import type { CliHealth } from "@edamame/shared/settings"
import { cn } from "cn"

import { Group, Row } from "@/components/grouped-list"

function isHealthy({ installed, loggedIn }: CliHealth) {
  return installed && loggedIn
}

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

/** One row per CLI the server knows. One that works is enough. */
export function CliHealthGroup({ clis }: { clis: CliHealth[] }) {
  if (clis.length === 0) {
    return null
  }
  const hasWorking = clis.some(isHealthy)
  return (
    <Group title="What the peas run on">
      {clis.map((cli) => (
        <CliRow
          key={cli.id}
          cli={cli}
          isOptional={hasWorking && !cli.installed}
        />
      ))}
    </Group>
  )
}

interface CliRowProps {
  cli: CliHealth
  /** Not there, and nobody needs it: that is no problem to point out. */
  isOptional: boolean
}

function CliRow({ cli, isOptional }: CliRowProps) {
  const { title, detail } = healthText(cli)
  const dot = isHealthy(cli) ? "bg-tint" : "bg-destructive"
  return (
    <Row
      icon={
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            isOptional ? "bg-muted-foreground" : dot,
          )}
        />
      }
      title={title}
      detail={
        isOptional
          ? "Optional. Install it on the server for more brains to pick from."
          : (cli.hint ?? detail)
      }
      value={cli.version ?? undefined}
    />
  )
}
