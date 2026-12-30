import type { Problem } from "@edamame/shared/problems"
import type { ReactNode } from "react"

import { Group, Row } from "@/components/grouped-list"
import { Sheet } from "@/components/sheet"
import { useLive } from "@/lib/live/store"
import { momentText } from "@/lib/time"

import { factLabel, factText, problemTitle, timesText } from "./problem-text"
import { TextBlock } from "./text-block"

const JSON_INDENT = 2

interface ProblemSheetProps {
  problem: Problem
  isOpen: boolean
  onClose: () => void
}

/** All that is kept of a problem, and under it all that could be shared. */
export function ProblemSheet({ problem, isOpen, onClose }: ProblemSheetProps) {
  const { count, firstSeenAt, lastSeenAt, message, stack, stderr } = problem
  const pea = useLive((state) => state.peas[problem.peaId ?? ""])
  return (
    <Sheet open={isOpen} onClose={onClose} title="Problem">
      <Group
        title="Kept on your machine"
        footer="Only what is under “What would be shared” can ever leave it, and only when you turn sharing on."
      >
        <Row title={problemTitle(problem)} detail={message ?? undefined} />
        <Row title="Last time" value={momentText(lastSeenAt)} />
        {count > 1 && (
          <Row title="First time" value={momentText(firstSeenAt)} />
        )}
        <Row title="How often" value={timesText(count)} />
        {pea && <Row title="Pea" value={pea.name} />}
        <Fact label="Where" value={problem.where} />
        {problem.errorName !== null && (
          <Fact label="Error" value={problem.errorName} />
        )}
        {Object.entries(problem.context).map(([key, value]) => (
          <Fact key={key} label={factLabel(key)} value={factText(value)} />
        ))}
      </Group>
      {stack !== null && (
        <Section title="Where in the code">
          <TextBlock label="Where in the code" text={stack} />
        </Section>
      )}
      {stderr !== null && (
        <Section title="Last words of the CLI">
          <TextBlock label="Last words of the CLI" text={stderr} />
        </Section>
      )}
      <Section title="What would be shared">
        <TextBlock
          label="What would be shared"
          text={JSON.stringify(problem.report, null, JSON_INDENT)}
        />
        <p className="px-4 pt-2 text-[13px] text-pretty text-muted-foreground">
          {problem.sharedAt === null
            ? "This has not been shared. A report would have exactly this and a random id for your install."
            : `Shared ${momentText(problem.sharedAt)}: exactly this, and a random id for your install.`}
        </p>
      </Section>
    </Sheet>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return <Row title={label} detail={value} />
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="px-4 text-[13px] text-muted-foreground">{title}</h2>
      {children}
    </section>
  )
}
