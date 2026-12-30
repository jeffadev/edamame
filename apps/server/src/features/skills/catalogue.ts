import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { z } from "zod"

import { errorMessage } from "../../lib/text"

const SKILLS_DIR = join(import.meta.dir, "../../../skills")
const FILE_PATTERN = /^---\n(.*?)\n---\n(.*)$/s

const headerSchema = z.object({
  name: z.string().regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(1),
  /** Part of every prompt, instead of opened when needed. */
  always: z.boolean().default(false),
})

export type Skill = z.infer<typeof headerSchema> & { body: string }

export function parseSkill(folder: string, file: string): Skill {
  const [, header, body] = FILE_PATTERN.exec(file) ?? []
  if (header === undefined || !body?.trim()) {
    throw new Error(`Skill ${folder} needs a header between --- lines and text`)
  }
  try {
    const skill = headerSchema.parse(Bun.YAML.parse(header))
    if (skill.name !== folder) {
      throw new Error(`it is named ${skill.name}`)
    }
    return { ...skill, body: body.trim() }
  } catch (error) {
    throw new Error(`Skill ${folder}: ${errorMessage(error)}`, { cause: error })
  }
}

/** Reads skills/<name>/SKILL.md, in order of name. Fails on a broken one. */
export function loadSkills(dir = SKILLS_DIR) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) =>
      parseSkill(name, readFileSync(join(dir, name, "SKILL.md"), "utf8")),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}
