import { z } from "zod"

import { NotFoundError } from "../../lib/errors"
import { defineTool, type ToolDeps } from "./define-tool"

export function createSkillTools({ skills }: Pick<ToolDeps, "skills">) {
  const onDemand = skills.filter((skill) => !skill.always)
  return [
    defineTool(
      "use_skill",
      "Open one of your skills: a short how-to for a kind of text or job. Read it before you start, then follow it.",
      { name: z.enum(onDemand.map((skill) => skill.name)) },
      ({ name }) => {
        const skill = onDemand.find((candidate) => candidate.name === name)
        return skill
          ? Promise.resolve(skill.body)
          : Promise.reject(new NotFoundError("That skill"))
      },
    ),
  ]
}
