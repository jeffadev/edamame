import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { PeaPage } from "@/pea-page"

const searchSchema = z.object({
  /** Seq of a message to land on. */
  at: z.number().optional().catch(undefined),
  /** The contact card, so the back gesture closes it. */
  card: z.boolean().optional().catch(undefined),
})

export const Route = createFileRoute("/p/$peaId")({
  validateSearch: searchSchema,
  component: PeaPage,
})
