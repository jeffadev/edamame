import type { PeaModel } from "@edamame/shared/models"
import { type CreatePeaInput, PEA_NAME_MAX } from "@edamame/shared/peas"
import { z } from "zod"

import { parseJsonReply } from "../../lib/json-reply"
import { errorMessage } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { Clis } from "../engine/clis"

const HUES = 360
const FALLBACK_NAMES = [
  "Mabel",
  "Otis",
  "Ingrid",
  "Tomás",
  "Amara",
  "Kenji",
  "Noor",
  "Felix",
  "Priya",
  "Desmond",
  "Lucía",
  "Anselm",
  "Yuki",
  "Teodora",
  "Kofi",
  "Marguerite",
  "Idris",
  "Saoirse",
  "Ravi",
  "Odette",
]
const ORIGINS = [
  "West African",
  "Scandinavian",
  "Latin American",
  "South Asian",
  "East Asian",
  "Slavic",
  "Middle Eastern",
  "Irish or Scottish",
  "Mediterranean",
  "old-fashioned English",
  "Pacific Islander",
  "Central European",
  "Persian or Turkish",
  "French or Belgian",
]
const LETTERS = Array.from("ABCDEFGHIJKLMNOPRSTUVWYZ")
/** Left alone, every pea comes out "warm and direct". */
const TEMPERAMENTS = [
  "dry and blunt",
  "sunny and upbeat",
  "calm and thoughtful",
  "playful and teasing",
  "brisk and no-nonsense",
  "gentle and patient",
  "wry and observant",
  "earnest and encouraging",
  "laid-back and unbothered",
  "sharp and curious",
]

const SYSTEM_PROMPT = `You invent characters for a chat app full of small, friendly AI companions called peas. Reply with one JSON object and nothing else:
{"name": string, "tagline": string, "personality": string, "hue": number}

name: a realistic human first name, one word, that a real person could have. Never a food, plant or pun.
tagline: at most six words, lower case, no full stop, about their manner, like "dry wit, straight answers" or "calm and thorough".
personality: exactly two sentences in the second person ("You are..."), about temperament and how they talk: for example blunt or gentle, dry or sunny, brisk or patient, how they joke. Keep them someone you would want to text every day: clear, easy to talk to, useful. No hobbies, jobs, backstory, favourite things or activities, and nothing they would have to pretend to be doing. Never mention peas, apps, computers or being an AI.
hue: 0 to 359, a colour that suits them.`

const identitySchema = z.object({
  name: z.string().trim().min(1).max(PEA_NAME_MAX),
  tagline: z.string().trim().max(120).catch(""),
  personality: z.string().trim().max(1000).catch(""),
  hue: z.number().min(0).max(HUES).catch(100),
})
export type Identity = z.infer<typeof identitySchema>

function pick<Item>(items: readonly Item[], fallback: Item) {
  return items[Math.floor(Math.random() * items.length)] ?? fallback
}

function isTaken(name: string, taken: string[]) {
  return taken.some((other) => other.toLowerCase() === name.toLowerCase())
}

/** Used when the model cannot be reached: sprouting never fails. */
export function fallbackIdentity(taken: string[]): Identity {
  const free = FALLBACK_NAMES.filter((name) => !isTaken(name, taken))
  return {
    name: pick(free, `Pea ${String(taken.length + 1)}`),
    tagline: "curious about everything",
    personality:
      "You are curious, kind and a little cheeky. You ask good questions and remember the answers.",
    hue: Math.floor(Math.random() * HUES),
  }
}

export function createNaming(clis: Clis, report: ReportProblem) {
  /** Fills in whatever the caller did not choose. Never throws. */
  return async function inventIdentity(
    peaId: string,
    input: CreatePeaInput & { model: PeaModel },
    taken: string[],
  ): Promise<Identity> {
    // Left alone, a model picks the same few names over and over.
    const nudge = `The name should be of ${pick(ORIGINS, "any")} origin and start with ${pick(LETTERS, "A")}, or the letter closest to it that gives a good name.`
    const wishes = [
      input.name ? `Their name is already chosen: ${input.name}.` : nudge,
      input.personality
        ? `They were described as: ${input.personality}`
        : `Their temperament: ${pick(TEMPERAMENTS, "easygoing")}.`,
      input.purpose && `Their job: ${input.purpose}`,
      !input.name && taken.length && `Names already used: ${taken.join(", ")}.`,
    ]
    try {
      const cli = clis.forModel(input.model)
      const reply = await cli.ask({
        pea: { id: peaId, name: input.name ?? "New pea", hue: 0 },
        kind: "naming",
        model: cli.smallModel,
        systemPrompt: SYSTEM_PROMPT,
        prompt: wishes.filter(Boolean).join("\n"),
      })
      const identity = parseJsonReply(reply, identitySchema)
      return !input.name && isTaken(identity.name, taken)
        ? { ...identity, name: fallbackIdentity(taken).name }
        : identity
    } catch (error) {
      console.error("Could not invent a pea:", errorMessage(error))
      const where = "peas.naming"
      report({ kind: "internal_error", where, error, peaId })
      return fallbackIdentity(taken)
    }
  }
}

export type InventIdentity = ReturnType<typeof createNaming>
