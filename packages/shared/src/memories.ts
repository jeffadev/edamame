import { z } from "zod"

export const MEMORY_KINDS = [
  "fact",
  "preference",
  "person",
  "project",
  "note",
] as const
/** pea: saved with the remember tool. user: typed in the UI. auto: extracted at compaction. */
export const MEMORY_SOURCES = ["pea", "user", "auto"] as const

export const MEMORY_TEXT_MAX = 2000

export const memorySchema = z.object({
  id: z.string(),
  peaId: z.string(),
  text: z.string(),
  kind: z.enum(MEMORY_KINDS),
  /** Pinned memories are always in the pea's prompt and never consolidated away. */
  pinned: z.boolean(),
  source: z.enum(MEMORY_SOURCES),
  createdAt: z.number(),
  updatedAt: z.number(),
})
export type Memory = z.infer<typeof memorySchema>

export const createMemoryInputSchema = z.object({
  text: z.string().trim().min(1).max(MEMORY_TEXT_MAX),
  kind: z.enum(MEMORY_KINDS).optional(),
  pinned: z.boolean().optional(),
})
export type CreateMemoryInput = z.infer<typeof createMemoryInputSchema>

export const updateMemoryInputSchema = z.object({
  text: z.string().trim().min(1).max(MEMORY_TEXT_MAX).optional(),
  kind: z.enum(MEMORY_KINDS).optional(),
  pinned: z.boolean().optional(),
})
export type UpdateMemoryInput = z.infer<typeof updateMemoryInputSchema>

/** Summary of one retired context segment. */
export const segmentSummarySchema = z.object({
  id: z.string(),
  text: z.string(),
  fromAt: z.number(),
  toAt: z.number(),
})
export type SegmentSummary = z.infer<typeof segmentSummarySchema>

/** Everything the "Memory" section of a pea's contact card shows. */
export const memoryOverviewSchema = z.object({
  /** The long-running story so far: older segment summaries folded together. */
  digest: z.string(),
  recentSummaries: z.array(segmentSummarySchema),
  memories: z.array(memorySchema),
  stats: z.object({
    messageCount: z.number().int(),
    firstMessageAt: z.number().nullable(),
    /** How many times the context has been seamlessly rolled over. */
    segmentCount: z.number().int(),
    /** Size of the live context window right now, in tokens. */
    contextTokens: z.number().int(),
    /** The context rolls over once it passes this. */
    rotateAtTokens: z.number().int(),
  }),
})
export type MemoryOverview = z.infer<typeof memoryOverviewSchema>
